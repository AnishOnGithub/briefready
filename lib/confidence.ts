import { isSingleAnswer } from "./carry-over";
import { withCurrencyCheck } from "./currency";
import { isHedged } from "./features";
import { cleanQuote, normalise } from "./quote-check";
import { rulesOnlyItems, type RuleOutput } from "./rules";
import { detectVagueTerms } from "./vague-terms";
import type { Check, ProjectType, ReviewItem, Sources } from "./types";

/**
 * "Check this": points of an AI review a person should look at first.
 *
 * The AI and the rules read the same text separately. Where they disagree, or where the AI's label
 * does not fit the words it quotes, one of them is wrong, and only a person can say which.
 * A flag never changes a label.
 */

/** What the rules make of a topic, leaving out passing mentions and single vague words. */
function ruleReading(sources: Sources, rules: RuleOutput, type: ProjectType, allText: string): ReviewItem[] {
  return withCurrencyCheck(rulesOnlyItems(sources.request, rules, type), allText).filter((i) => i.checklistField && !i.vague && !/^r-(field|deliverable)/.test(i.id));
}

const overlaps = (a: ReviewItem, b: ReviewItem) => Boolean(a.span && b.span && a.span.start < b.span.end && b.span.start < a.span.end);
const short = (s: string) => (s.length > 60 ? `${s.slice(0, 57).trimEnd()}…` : s);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export interface FlagInput {
  items: ReviewItem[];
  sources: Sources;
  /** Everything written in the exchange, for the currency of a budget. */
  allText?: string;
  rules: RuleOutput;
  type: ProjectType;
  /** The quotes exactly as the model wrote them, by item id, to see which needed forgiving to match. */
  modelQuotes?: Map<string, string>;
  /** Checklist topics the model called Missing. */
  modelMissing?: Set<string>;
}

export function flagItems({ items, sources, allText = sources.request, rules, type, modelQuotes, modelMissing }: FlagInput): ReviewItem[] {
  const reading = ruleReading(sources, rules, type, allText);

  const check = (item: ReviewItem): Check | undefined => {
    if (item.source === "user") return undefined;
    const field = item.checklistField;

    if (item.label === "missing") {
      const found = field && reading.find((r) => r.checklistField === field);
      return found ? { kind: "missed", why: `Marked Missing, but the rules found “${short(found.quote!)}” in the text.` } : undefined;
    }

    if (item.origin === "reply" && item.label === "confirmed" && isSingleAnswer(field)) {
      const earlier = item.history?.at(-1)?.quote ?? items.find((o) => o !== item && o.checklistField === field && o.label === "confirmed" && (o.origin ?? "request") === "request")?.quote;
      if (earlier && earlier.toLowerCase() !== item.quote?.toLowerCase()) return { kind: "contradiction", why: `The reply says “${short(item.quote ?? item.text)}”, the client said “${short(earlier)}” before.` };
    }

    // The rules found what the AI called Missing: their point took its place (lib/safety-net.ts).
    if (item.source === "rules" && !item.vague && field && modelMissing?.has(field) && !items.some((o) => o.source === "model" && o.checklistField === field)) {
      return { kind: "missed", why: `The AI marked this Missing, but the rules found “${short(item.quote ?? item.text)}” in the text.` };
    }

    if (item.source !== "model") return undefined;
    const text = item.origin === "reply" ? (sources.reply ?? "") : sources.request;

    if (item.label === "confirmed" && item.quote) {
      const vague = detectVagueTerms(item.quote)[0];
      if (vague) return { kind: "hedged", why: `Marked Confirmed, but the client’s words include “${vague.term}”.` };
      if (item.span && isHedged(text, item.span)) return { kind: "hedged", why: "Marked Confirmed, but the client hedges in the same sentence." };
    }

    const twin = item.origin !== "reply" && reading.find((r) => r.checklistField === field && (overlaps(r, item) || isSingleAnswer(field)));
    if (twin && twin.label !== item.label) {
      if (item.label === "confirmed") return { kind: "disagree", why: `The rules read “${short(twin.quote!)}” as Unclear${twin.reason ? `: ${lower(twin.reason)}` : ""}.` };
      if (field !== "budget" || twin.label === "confirmed") return { kind: "disagree", why: `The rules read “${short(twin.quote!)}” as a clear answer.` };
    }

    const asWritten = modelQuotes?.get(item.id);
    if (item.quoteVerified && asWritten && cleanQuote(asWritten) !== item.quote) {
      const sameLetters = normalise(cleanQuote(asWritten)).text.replace(/[.,;:!?]+$/, "") === normalise(item.quote ?? "").text;
      return { kind: "loose_quote", why: sameLetters ? "The AI’s quote matched only after ignoring capitals, spacing or punctuation." : "The AI quoted this slightly wrong. The words shown are the client’s own." };
    }
    return undefined;
  };

  return items.map((i) => {
    const c = check(i);
    return c ? { ...i, check: c } : i;
  });
}

/** Flags the user has not dealt with yet: changing the point, or saying it is right, settles one. */
export const needsCheck = (i: ReviewItem) => Boolean(i.check && !i.checkDone && !i.changedFrom);
