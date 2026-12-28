import { needsCheck } from "./confidence";
import { priorityOf } from "./questions";
import type { ProjectType, ReviewItem } from "./types";

export interface Readiness {
  confirmed: number;
  unclear: number;
  missing: number;
  total: number;
  /** confirmed ÷ (confirmed + unclear + missing), 0–100, rounded */
  percent: number;
  /** Open items that block pricing (P1) */
  blockers: number;
  /** Open items needed before work starts (P2) */
  beforeStart: number;
  /** Points flagged "Check this" that the user has not looked at. */
  toCheck: number;
  verdict: string;
  /** Plain-language version for the summary card */
  headline: string;
  detail: string;
  level: "empty" | "not_ready" | "ready_to_quote" | "ready";
}

/** Up to this many open details, a price will hold. With more, it is a rough one. */
export const FEW_DETAILS = 2;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function computeReadiness(items: ReviewItem[], type: ProjectType): Readiness {
  const confirmed = items.filter((i) => i.label === "confirmed").length;
  const unclear = items.filter((i) => i.label === "unclear").length;
  const missing = items.filter((i) => i.label === "missing").length;
  const total = confirmed + unclear + missing;
  const open = items.filter((i) => i.label !== "confirmed");
  const blockers = open.filter((i) => priorityOf(i, type) === 1).length;
  const beforeStart = open.filter((i) => priorityOf(i, type) === 2).length;
  const toCheck = items.filter(needsCheck).length;
  const percent = total === 0 ? 0 : Math.round((confirmed / total) * 100);

  if (total === 0) {
    return { confirmed, unclear, missing, total, percent, blockers, beforeStart, toCheck, verdict: "Nothing to review yet", headline: "Nothing to review yet", detail: "Add a point to get started.", level: "empty" };
  }
  if (blockers > 0) {
    return {
      confirmed, unclear, missing, total, percent, blockers, beforeStart, toCheck,
      verdict: `Not ready to quote: ${plural(blockers, "decision blocks", "decisions block")} pricing`,
      headline: "Not ready to quote yet",
      detail: `${blockers === 1 ? "1 point needs" : `${blockers} points need`} an answer before you can price this. ${blockers === 1 ? "It is" : "They are"} tagged “Blocks quote” below.`,
      level: "not_ready",
    };
  }
  if (open.length > 0) {
    const rough = beforeStart > FEW_DETAILS;
    const quote = rough ? "Enough for a rough quote" : "Ready to quote";
    return {
      confirmed, unclear, missing, total, percent, blockers, beforeStart, toCheck,
      verdict:
        beforeStart > 0
          ? `${quote}: settle ${plural(beforeStart, "detail", "details")} before starting`
          : `Ready to start: ${plural(open.length, "minor point", "minor points")} left open`,
      headline: beforeStart > 0 ? quote : "Ready to start",
      detail:
        beforeStart > 0
          ? `${rough ? "" : "You can price this. "}Settle ${plural(beforeStart, "detail", "details")} before work starts.`
          : `Only ${plural(open.length, "minor point is", "minor points are")} left open.`,
      level: "ready_to_quote",
    };
  }
  return { confirmed, unclear, missing, total, percent, blockers, beforeStart, toCheck, verdict: "Ready to start: every point is confirmed", headline: "Ready to start", detail: "Every point is confirmed.", level: "ready" };
}
