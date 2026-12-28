import type { EvalSummary } from "./eval-summary";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One line about how the app was tested. Percentages are rounded down, so 99.6% never reads as 100%. */
export function proofLine(s: EvalSummary): string {
  const tested = [s.written > 0 || s.real === 0 ? count(s.written, "written request", "written requests") : "", s.real > 0 ? count(s.real, "real one", "real ones") : ""].filter(Boolean).join(" and ");
  const total = s.written + s.real;
  const parts = [`Tested on ${tested}: ${count(s.confirmedWithoutQuote, "confirmed point", "confirmed points")} without a quote`];
  if (s.aiReviewed > 0 && s.aiFeatures.of > 0) {
    const pct = Math.floor((s.aiFeatures.found / s.aiFeatures.of) * 100);
    parts.push(`AI review found ${pct}% of features${s.aiReviewed < total ? ` in the ${s.aiReviewed} it was run on` : ""}`);
  }
  return parts.join(" · ");
}
