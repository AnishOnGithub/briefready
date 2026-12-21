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
  verdict: string;
  level: "empty" | "not_ready" | "ready_to_quote" | "ready";
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function computeReadiness(items: ReviewItem[], type: ProjectType): Readiness {
  const confirmed = items.filter((i) => i.label === "confirmed").length;
  const unclear = items.filter((i) => i.label === "unclear").length;
  const missing = items.filter((i) => i.label === "missing").length;
  const total = confirmed + unclear + missing;
  const open = items.filter((i) => i.label !== "confirmed");
  const blockers = open.filter((i) => priorityOf(i, type) === 1).length;
  const beforeStart = open.filter((i) => priorityOf(i, type) === 2).length;
  const percent = total === 0 ? 0 : Math.round((confirmed / total) * 100);

  if (total === 0) {
    return { confirmed, unclear, missing, total, percent, blockers, beforeStart, verdict: "Nothing to review yet", level: "empty" };
  }
  if (blockers > 0) {
    return {
      confirmed, unclear, missing, total, percent, blockers, beforeStart,
      verdict: `Not ready to quote: ${plural(blockers, "decision blocks", "decisions block")} pricing`,
      level: "not_ready",
    };
  }
  if (open.length > 0) {
    return {
      confirmed, unclear, missing, total, percent, blockers, beforeStart,
      verdict:
        beforeStart > 0
          ? `Ready to quote: settle ${plural(beforeStart, "detail", "details")} before starting`
          : `Ready to start: ${plural(open.length, "minor point", "minor points")} left open`,
      level: "ready_to_quote",
    };
  }
  return { confirmed, unclear, missing, total, percent, blockers, beforeStart, verdict: "Ready to start: every point is confirmed", level: "ready" };
}
