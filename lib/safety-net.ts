import { extractFeatures } from "./features";
import { rulesOnlyItems, vagueItems, type RuleOutput } from "./rules";
import type { ProjectType, ReviewItem } from "./types";

/**
 * The rules read every request too. This gives the points they found and the model did not, so an
 * AI review never holds less than the free one.
 */

const overlaps = (a: ReviewItem, b: ReviewItem) => Boolean(a.span && b.span && a.span.start < b.span.end && b.span.start < a.span.end);

/** "An app so members can book classes and track workouts": names what is built, lists no feature. */
const isDeliverable = (i: ReviewItem) => i.category === "deliverables";
const isWholeProject = (i: ReviewItem) => isDeliverable(i) && (!i.checklistField || i.checklistField === "purpose");

/** What kind of feature a point is about, so the same feature quoted from another sentence is recognised. */
const featureKeys = (i: ReviewItem): string[] => (i.quote ? [...extractFeatures(i.quote), ...extractFeatures(`Users can ${i.quote}`)].map((f) => f.key).filter((k) => k !== "other") : []);

/**
 * The model quoted "card through Stripe" where the client wrote "pay by card through Stripe". When
 * the rules read the same topic the same way, the point keeps the client's fuller words. Items of a
 * list ("a logo, a colour palette") share a topic and keep their own words.
 */
export function withFullerQuotes(text: string, rules: RuleOutput, type: ProjectType, model: ReviewItem[]): ReviewItem[] {
  const topics = rulesOnlyItems(text, rules, type).filter((r) => r.id.startsWith("r-topic-") && r.span);
  return model.map((i) => {
    if (!i.span || !i.quoteVerified || model.filter((m) => m.label !== "missing" && m.checklistField === i.checklistField).length > 1 || (i.origin ?? "request") !== "request") return i;
    const { start, end } = i.span;
    const fuller = topics.find((r) => r.checklistField === i.checklistField && r.label === i.label && r.span!.start <= start && end <= r.span!.end && r.span!.end - r.span!.start > end - start);
    return fuller ? { ...i, span: fuller.span, quote: text.slice(fuller.span!.start, fuller.span!.end) } : i;
  });
}

export function missedByModel(text: string, rules: RuleOutput, type: ProjectType, model: ReviewItem[], origin: "request" | "reply" = "request"): ReviewItem[] {
  const here = model.filter((i) => (i.origin ?? "request") === origin);
  // An AI point whose quote is not in the text is no evidence that the topic is covered.
  const stated = here.filter((i) => i.label !== "missing" && i.quoteVerified !== false);
  const hasFeature = stated.some((i) => i.category === "features");

  const sameField = (r: ReviewItem) => stated.some((i) => i.checklistField === r.checklistField);

  const missed = rulesOnlyItems(text, rules, type, origin).filter((r) => {
    if (r.vague) return false; // below, once it is known which points stay
    const sameWords = stated.filter((i) => overlaps(i, r));
    // Every feature is a point of its own: another feature does not cover it.
    if (r.feature) {
      if (!hasFeature) return true;
      return !sameWords.some((i) => !isDeliverable(i)) && !stated.some((i) => i.category === "features" && featureKeys(i).includes(r.feature!));
    }
    // Each stated date and amount counts, also next to another one.
    if (/^r-(?:date|budget)-/.test(r.id)) return sameWords.length === 0;
    if (r.id === "r-deliverable") return sameWords.length === 0 && !stated.some(isWholeProject);
    // A word that only touches a topic keeps it from being Missing, unless the model used it for something else.
    if (r.id.startsWith("r-field-")) return sameWords.length === 0 && !sameField(r);
    // A topic with an answer is never left as Missing, also when the model used the same words for another one.
    return !sameField(r);
  });
  return [...missed, ...vagueItems(text, rules.vague, type, [...here, ...missed], origin)];
}
