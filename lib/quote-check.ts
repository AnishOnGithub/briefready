import type { MessageRange, ReviewItem, Sources, Span } from "./types";

/**
 * Improvement 1: quote grounding.
 *
 * Every Confirmed/Unclear quote from the model must exist in the text it claims to come from.
 * Matching goes from strict to forgiving, and the first step that succeeds wins:
 *   1. exact;
 *   2. normalised: whitespace, curly vs straight quotes, dash variants and letter case;
 *   3. re-anchored: the closest passage with the same words in the same order (reanchorQuote).
 * Whatever matched, the point shows the client's real text, never the model's version of it.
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

/* ------------------------------------------------------------------ */
/* Re-anchoring                                                         */
/* ------------------------------------------------------------------ */

/** Share of the words that must agree, both of the quote and of the passage it is matched to. */
const MIN_OVERLAP = 0.85;

/** Small words a model drops or swaps without changing the meaning. They do not count either way. */
const FILLER = /^(?:a|an|the|my|our|your|their|his|her|its|this|that|these|those|also|just|please)$/;

/**
 * Words that change what a sentence says. A passage that differs from the quote in one of these is
 * not the same statement, however many other words agree.
 */
const DECISIVE =
  /[\d£$€₹¥%]|^(?:no|not|never|none|nothing|without|except|unless|cannot|only|instead|if|or|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|half|both|hundred|thousand|lakhs?|crores?|million|k|usd|inr|eur|gbp|rs|rupees?|dollars?|euros?|pounds?|maybe|perhaps|possibly|probably|might|may|could|ideally|hopefully|optional(?:ly)?|eventually|later|around|about|roughly|approximately|approx|almost|nearly|under|over|below|above|within|before|after|until|by|from|up|least|most|maximum|minimum|max|min|more|less|per|each|every|daily|weekly|monthly|yearly|days?|weeks?|months?|years?|today|tomorrow|next|end|start|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$|n't$/;

interface Token {
  word: string;
  start: number;
  end: number;
}

function tokens(text: string): Token[] {
  return [...text.matchAll(/[\p{L}\p{M}\p{N}£$€₹¥%]+(?:['\u2019.,][\p{L}\p{M}\p{N}]+)*/gu)].map((m) => ({ word: normalise(m[0]).text, start: m.index, end: m.index + m[0].length }));
}

/** Edits needed to turn one word into the other, counted up to 2. A swap of two letters counts as 2. */
function withinTwoEdits(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 2) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]));
    prev = row;
  }
  return prev[b.length] <= 2;
}

/** The same word, an inflection of it ("workout", "workouts") or a corrected typo ("recieve", "receive"). */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4 || a[0] !== b[0] || DECISIVE.test(a) || DECISIVE.test(b)) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return /^(?:e?s|e?d|ing|'s)$/.test(long.slice(short.length)) && long.startsWith(short) ? true : short.length >= 6 && withinTwoEdits(a, b);
}

/**
 * The passage a slightly wrong quote was taken from, or null.
 *
 * Models drop or swap small words ("track workouts" for "track their workouts"). Throwing the
 * point away for that loses a real fact, so the closest passage is looked up instead: the same
 * words in the same order, at least 85% of them on both sides, inside one message.
 *
 * It must not let an invented fact through, so two things are never forgiven: a difference in a
 * word that changes the meaning (an amount, a date, "not", "maybe"), and a word the client never used.
 */
export function reanchorQuote(text: string, quote: string, within: MessageRange[] = [{ id: "", start: 0, end: text.length }], used?: Set<string>): Span | null {
  const allQuoted = tokens(cleanQuote(quote));
  const quoted = allQuoted.filter((t) => !FILLER.test(t.word));
  if (quoted.length < 2) return null;
  const known = tokens(text);
  if (!quoted.every((q) => known.some((k) => sameWord(q.word, k.word)))) return null;

  let best: { span: Span; score: number; fresh: boolean } | null = null;
  for (const range of within) {
    const all = known.filter((t) => t.start >= range.start && t.end <= range.end);
    const source = all.filter((t) => !FILLER.test(t.word));

    // Cheapest way to turn a passage into the quote by adding and leaving out words, for every
    // place the passage can end. It may start anywhere, so row 0 costs nothing.
    interface Cell { cost: number; from: number; hits: number; safe: boolean }
    let row: Cell[] = Array.from({ length: source.length + 1 }, (_, i) => ({ cost: 0, from: i, hits: 0, safe: true }));
    for (const q of quoted) {
      const next: Cell[] = [{ ...row[0], cost: row[0].cost + 1, safe: row[0].safe && !DECISIVE.test(q.word) }];
      for (let i = 1; i <= source.length; i++) {
        const s = source[i - 1];
        const options: Cell[] = [
          { ...row[i], cost: row[i].cost + 1, safe: row[i].safe && !DECISIVE.test(q.word) },
          { ...next[i - 1], cost: next[i - 1].cost + 1, safe: next[i - 1].safe && !DECISIVE.test(s.word) },
        ];
        if (sameWord(q.word, s.word)) options.unshift({ ...row[i - 1], hits: row[i - 1].hits + 1 });
        next[i] = options.reduce((a, b) => (Number(b.safe) - Number(a.safe) || a.cost - b.cost) > 0 ? b : a);
      }
      row = next;
    }

    for (let i = 1; i <= source.length; i++) {
      const { from, hits, safe } = row[i];
      if (!safe || i <= from) continue;
      const score = Math.min(hits / quoted.length, hits / (i - from));
      if (score < MIN_OVERLAP) continue;
      let start = source[from].start;
      // "an app …" in the quote: take the client's "an" along.
      const before = all[all.indexOf(source[from]) - 1];
      if (FILLER.test(allQuoted[0].word) && before && FILLER.test(before.word)) start = before.start;
      const span = { start, end: source[i - 1].end };
      const fresh = !used?.has(`${span.start}:${span.end}`);
      if (!best || score > best.score || (score === best.score && fresh && !best.fresh)) best = { span, score, fresh };
    }
  }
  if (!best) return null;
  used?.add(`${best.span.start}:${best.span.end}`);
  return best.span;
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
 * - nearly found -> the same, with the quote replaced by the client's real words. The label stays.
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
    const taken = used[origin === "reply" ? "reply" : "request"];
    const within = origin === "request" ? sources.ranges : undefined;
    const span = text ? (findQuote(text, quote, taken, within) ?? reanchorQuote(text, quote, within, taken)) : null;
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
