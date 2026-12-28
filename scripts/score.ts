import { extractDates } from "../lib/dates";
import { extractMoney } from "../lib/money";
import type { AnalysisResult, Label, ReviewItem } from "../lib/types";
import { REF_TIME, type Fixture } from "./fixtures";

/**
 * How a review is compared with the hand labels.
 *
 * - A checklist topic matches by its field key. Its label in the review is the strongest one any of
 *   its points has: confirmed, then unclear, then missing.
 * - A feature matches when a point's quote covers at least half of the characters of the labelled quote.
 */
export const LABELS: Label[] = ["confirmed", "unclear", "missing"];

export interface Pair {
  what: string;
  expected: Label;
  got: Label;
  /** One of the points behind it says "Check this". */
  flagged?: boolean;
}
export interface Score {
  id: string;
  typeOk: boolean;
  pairs: Pair[];
  /** Revisions, payment terms and ownership: nearly always Missing, so they are kept out of the main scores. */
  contract: Pair[];
  /** Labelled features, and the label the review gave each (missing when it was not found). */
  features: Pair[];
  /** Feature points in the review that match no labelled feature. */
  extraFeatures: string[];
  /** undefined when the fixture has no value to compare. */
  budgetOk?: boolean;
  dateOk?: boolean;
}

/** Added to every project type on 28 December 2026. Counting them with the rest would lift every score. */
const CONTRACT_FIELDS = new Set(["revisions", "payment_terms", "ownership"]);
const FEATURE_FIELDS = new Set(["features", "core_features"]);
const strongest = (items: ReviewItem[]): Label => LABELS.find((l) => items.some((i) => i.label === l)) ?? "missing";

function spansOf(text: string, quote: string): Array<{ start: number; end: number }> {
  const out = [];
  for (let at = text.indexOf(quote); at !== -1; at = text.indexOf(quote, at + 1)) out.push({ start: at, end: at + quote.length });
  return out;
}
export function covers(text: string, quote: string, span: { start: number; end: number } | undefined): boolean {
  if (!span) return false;
  return spansOf(text, quote).some((s) => Math.min(s.end, span.end) - Math.max(s.start, span.start) >= quote.length / 2);
}

/** The amount a point states, read from its own quote. */
export function budgetOf(item: ReviewItem) {
  const q = item.quote ?? "";
  return extractMoney(q)[0] ?? extractMoney(`budget ${q}`)[0];
}
export function dateOf(item: ReviewItem): string | undefined {
  return extractDates(item.quote ?? "", new Date(REF_TIME))[0]?.iso;
}

export function scoreFixture(f: Fixture, r: AnalysisResult, text = f.text): Score {
  const byField = (k: string) => r.items.filter((i) => i.checklistField === k);
  const topics = f.expected.map((e) => ({ what: e.fieldKey, expected: e.label, got: strongest(byField(e.fieldKey)), flagged: byField(e.fieldKey).some((i) => i.check) }));

  const isContract = (p: Pair) => CONTRACT_FIELDS.has(p.what);
  const pairs = topics.filter((p) => !isContract(p));
  // A review saved before these topics existed says nothing about them.
  const contract = topics.filter((p) => isContract(p) && byField(p.what).length > 0);

  const isFeature = (i: ReviewItem) => i.label !== "missing" && i.quote && (FEATURE_FIELDS.has(i.checklistField ?? "") || (i.category === "features" && !i.checklistField && !i.vague));
  const points = r.items.filter(isFeature);
  const features = f.features.map((e) => {
    const hits = r.items.filter((i) => i.label !== "missing" && covers(text, e.quote, i.span));
    return { what: e.quote, expected: e.label as Label, got: strongest(hits), flagged: hits.some((i) => i.check) };
  });
  const extraFeatures = points.filter((p) => !f.features.some((e) => covers(text, e.quote, p.span))).map((p) => p.quote!);

  const score: Score = { id: f.id, typeOk: r.projectType === f.projectType, pairs, contract, features, extraFeatures };
  const budget = f.expected.find((e) => e.fieldKey === "budget");
  if (budget?.budget) {
    const want = budget.budget;
    score.budgetOk = byField("budget").some((i) => {
      const got = i.label === "missing" ? undefined : budgetOf(i);
      return got && got.currency === want.currency && got.min === want.min && got.max === want.max && got.approx === want.approx;
    });
  } else if (budget?.label === "missing") score.budgetOk = byField("budget").every((i) => i.label === "missing");
  const deadline = f.expected.find((e) => e.fieldKey === "deadline");
  if (deadline?.date) score.dateOk = byField("deadline").some((i) => i.label !== "missing" && dateOf(i) === deadline.date);
  return score;
}

export interface Totals {
  n: number;
  typeOk: number;
  gaps: [number, number];
  labels: [number, number];
  contract: [number, number];
  features: [number, number];
  featurePrecision: [number, number];
  budget: [number, number];
  date: [number, number];
  matrix: Record<Label, Record<Label, number>>;
  /** Wrong labels that carry "Check this" / right labels that carry it. */
  flaggedWrong: [number, number];
  flaggedRight: [number, number];
}

export function total(scores: Score[]): Totals {
  const matrix = Object.fromEntries(LABELS.map((a) => [a, Object.fromEntries(LABELS.map((b) => [b, 0]))])) as Totals["matrix"];
  const t: Totals = { n: scores.length, typeOk: 0, gaps: [0, 0], labels: [0, 0], contract: [0, 0], features: [0, 0], featurePrecision: [0, 0], budget: [0, 0], date: [0, 0], matrix, flaggedWrong: [0, 0], flaggedRight: [0, 0] };
  const add = (x: [number, number], ok: boolean) => {
    x[0] += Number(ok);
    x[1]++;
  };
  for (const s of scores) {
    t.typeOk += Number(s.typeOk);
    for (const p of [...s.pairs, ...s.features]) add(p.expected === p.got ? t.flaggedRight : t.flaggedWrong, Boolean(p.flagged));
    for (const p of s.pairs) {
      matrix[p.expected][p.got]++;
      add(t.labels, p.expected === p.got);
      if (p.expected !== "confirmed") add(t.gaps, p.got !== "confirmed");
    }
    for (const p of s.contract) add(t.contract, p.expected === p.got);
    const found = s.features.filter((p) => p.got !== "missing").length;
    for (const p of s.features) {
      matrix[p.expected][p.got]++;
      add(t.features, p.got !== "missing");
    }
    t.featurePrecision[0] += found;
    t.featurePrecision[1] += found + s.extraFeatures.length;
    if (s.budgetOk !== undefined) add(t.budget, s.budgetOk);
    if (s.dateOk !== undefined) add(t.date, s.dateOk);
  }
  return t;
}

/** Precision, recall and F1 of one label, from the confusion matrix (rows expected, columns given). */
export function prf(m: Totals["matrix"], l: Label) {
  const tp = m[l][l];
  const given = LABELS.reduce((n, e) => n + m[e][l], 0);
  const expected = LABELS.reduce((n, g) => n + m[l][g], 0);
  const precision = given ? tp / given : 0;
  const recall = expected ? tp / expected : 0;
  return { precision, recall, f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0 };
}
