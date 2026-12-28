import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

/** What `npm run eval` measured, for the line under the results. Written by scripts/eval.ts, never by hand. */
export const EvalSummarySchema = z.object({
  written: z.number().int().nonnegative(),
  real: z.number().int().nonnegative(),
  /** Confirmed points without a matching quote, over every review. */
  confirmedWithoutQuote: z.number().int().nonnegative(),
  /** Requests with a live AI review, and the features found in them. */
  aiReviewed: z.number().int().nonnegative(),
  aiFeatures: z.object({ found: z.number().int().nonnegative(), of: z.number().int().nonnegative() }),
});
export type EvalSummary = z.infer<typeof EvalSummarySchema>;

/** Read while the page is built. Null when the file is missing or unreadable: then nothing is claimed. */
export function readEvalSummary(read = () => readFileSync(path.join(process.cwd(), "lib", "eval-summary.json"), "utf8")): EvalSummary | null {
  try {
    return EvalSummarySchema.parse(JSON.parse(read()));
  } catch {
    return null;
  }
}
