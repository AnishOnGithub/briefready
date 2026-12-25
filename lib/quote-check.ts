import type { MessageRange, ReviewItem, Sources, Span } from "./types";

/**
 * Improvement 1: quote grounding.
 *
 * Every Confirmed/Unclear quote from the model must exist in the text it claims to come from.
 * Matching is deliberately strict: exact first, then a normalised match that only forgives
 * whitespace, curly vs straight quotes, dash variants and letter case. No fuzzy matching,
 * because a "close enough" quote is exactly how invented facts slip through.
 */

const QUOTE_CHARS = /[\u2018\u2019\u201A\u201B\u2032\u0060\u00B4]/g; // ‘ ’ ‚ ‛ ′ ` ´
const DQUOTE_CHARS = /[\u201C\u201D\u201E\u201F\u2033\u00AB\u00BB]/g; // “ ” „ ‟ ″ « »
const DASH_CHARS = /[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g; // ‐ ‑ ‒ – — ― −

function normaliseChar(ch: string): string {
  return ch
    .replace(QUOTE_CHARS, "'")
    .replace(DQUOTE_CHARS, '"')
    .replace(DASH_CHARS, "-")
    .replace(/\u2026/g, "...")
    .toLowerCase();
}

export interface Normalised {
  text: string;
  /** map[i] = index in the original string of normalised character i */
  map: number[];
}

/** Normalise text while remembering where every normalised character came from. */
export function normalise(input: string): Normalised {
  let text = "";
  const map: number[] = [];
  let pendingSpace = -1;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      if (pendingSpace === -1) pendingSpace = i;
      continue;
    }
    if (pendingSpace !== -1) {
      if (text.length > 0) {
        text += " ";
        map.push(pendingSpace);
      }
      pendingSpace = -1;
    }
    const n = normaliseChar(ch);
    for (const c of n) {
      text += c;
      map.push(i);
    }
  }
  return { text, map };
}

const messageAt = (ranges: MessageRange[], start: number, end: number) => ranges.find((r) => start >= r.start && end <= r.end)?.id;

/** Strip wrapping quote marks, a trailing full stop and surrounding whitespace the model may add. */
export function cleanQuote(quote: string): string {
  let q = quote.trim();
  for (let k = 0; k < 2; k++) {
    q = q.replace(/^["'\u2018\u2019\u201C\u201D«]+/, "").replace(/["'\u2018\u2019\u201C\u201D»]+$/, "").trim();
  }
  q = q.replace(/^\.{3}|\u2026/, "").replace(/(\.{3}|\u2026)$/, "").trim();
  return q;
}

/** All occurrences of `quote` in `text`, as original-string spans. Exact matches first, then normalised. */
export function findQuoteSpans(text: string, quote: string): Span[] {
  const q = cleanQuote(quote);
  if (q.length === 0) return [];

  const exact: Span[] = [];
  for (let from = 0; ; ) {
    const i = text.indexOf(q, from);
    if (i === -1) break;
    exact.push({ start: i, end: i + q.length });
    from = i + 1;
  }
  if (exact.length > 0) return exact;

  // Try again without a trailing sentence punctuation the model may have added.
  const nt = normalise(text);
  const candidates = [normalise(q).text];
  const trimmed = candidates[0].replace(/[.,;:!?]+$/, "");
  if (trimmed !== candidates[0] && trimmed.length > 0) candidates.push(trimmed);

  for (const nq of candidates) {
    const spans: Span[] = [];
    for (let from = 0; ; ) {
      const i = nt.text.indexOf(nq, from);
      if (i === -1) break;
      const start = nt.map[i];
      const end = nt.map[i + nq.length - 1] + 1;
      spans.push({ start, end });
      from = i + 1;
    }
    if (spans.length > 0) return spans;
  }
  return [];
}

/** Find one span for a quote. If the same phrase appears more than once, prefer an occurrence not yet used. */
export function findQuote(text: string, quote: string, used?: Set<string>, within?: MessageRange[]): Span | null {
  const spans = findQuoteSpans(text, quote).filter((s) => !within || within.some((r) => s.start >= r.start && s.end <= r.end));
  if (spans.length === 0) return null;
  const free = used ? spans.find((s) => !used.has(`${s.start}:${s.end}`)) : undefined;
  const pick = free ?? spans[0];
  used?.add(`${pick.start}:${pick.end}`);
  return pick;
}

export interface QuoteCheckResult {
  items: ReviewItem[];
  verifiedQuotes: number;
  totalQuotes: number;
}

export const QUOTE_NOT_FOUND = "Quote not found in the text, please check";

/**
 * Verify every Confirmed/Unclear item's quote against its source text.
 * - found        -> quoteVerified: true, span set
 * - not found    -> never Confirmed: downgraded to Unclear with a visible badge
 * - no quote     -> dropped (an AI claim with no evidence is not shown)
 * User-written items are the user's own judgement: they are kept as they are and not counted.
 * Missing items carry no quote.
 */
export function verifyQuotes(items: ReviewItem[], sources: Sources): QuoteCheckResult {
  const used = { request: new Set<string>(), reply: new Set<string>() };
  let verified = 0;
  let total = 0;
  const out: ReviewItem[] = [];

  for (const item of items) {
    // Points taken from a message after the agreement were checked against that message when added.
    if (item.source === "user" || item.origin === "later") {
      out.push(item);
      continue;
    }
    if (item.label === "missing") {
      const { quote: _q, span: _s, quoteVerified: _v, ...rest } = item;
      void _q;
      void _s;
      void _v;
      out.push(rest);
      continue;
    }
    const quote = item.quote ? cleanQuote(item.quote) : "";
    if (!quote) continue; // no evidence: drop

    total++;
    const origin = item.origin ?? "request";
    const text = origin === "reply" ? (sources.reply ?? "") : sources.request;
    const span = text ? findQuote(text, quote, used[origin === "reply" ? "reply" : "request"], origin === "request" ? sources.ranges : undefined) : null;
    if (span) {
      verified++;
      const messageId = origin === "request" && sources.ranges ? messageAt(sources.ranges, span.start, span.end) : item.messageId;
      out.push({ ...item, quote: text.slice(span.start, span.end), span, messageId, quoteVerified: true, downgraded: undefined });
    } else {
      out.push({
        ...item,
        label: "unclear",
        span: undefined,
        quoteVerified: false,
        downgraded: item.label === "confirmed" ? true : item.downgraded,
        reason: item.reason ? `${QUOTE_NOT_FOUND}. ${item.reason}` : QUOTE_NOT_FOUND,
      });
    }
  }
  return { items: out, verifiedQuotes: verified, totalQuotes: total };
}
