import { describe, expect, it } from "vitest";
import { computeReadiness, FEW_DETAILS } from "@/lib/readiness";
import { getChecklist } from "@/lib/checklists";
import type { ReviewItem } from "@/lib/types";

const mk = (label: ReviewItem["label"], category: ReviewItem["category"], id: string): ReviewItem => ({ id, label, category, text: id, source: "model" });

describe("computeReadiness", () => {
  it("is confirmed ÷ all items", () => {
    const r = computeReadiness([mk("confirmed", "deliverables", "a"), mk("unclear", "timeline", "b"), mk("missing", "budget", "c"), mk("missing", "constraints", "d")], "website");
    expect(r).toMatchObject({ confirmed: 1, unclear: 1, missing: 2, total: 4, percent: 25, blockers: 2, level: "not_ready" });
    expect(r.verdict).toBe("Not ready to quote: 2 decisions block pricing");
  });

  it("says ready to quote when only P2/P3 items are open", () => {
    const r = computeReadiness([mk("confirmed", "deliverables", "a"), mk("missing", "acceptance", "b")], "website");
    expect(r.level).toBe("ready_to_quote");
    expect(r.verdict).toContain("1 detail before starting");
  });

  it("says “rough quote” once more than a few details are open", () => {
    // One open point for each topic that matters before the work starts.
    const details = getChecklist("website").filter((f) => f.priority === 2);
    const open = (n: number) => details.slice(0, n).map((f): ReviewItem => ({ ...mk("missing", f.category, f.key), checklistField: f.key }));
    const few = computeReadiness([mk("confirmed", "deliverables", "a"), ...open(FEW_DETAILS)], "website");
    expect([few.headline, few.detail]).toEqual(["Ready to quote", `You can price this. Settle ${FEW_DETAILS} details before work starts.`]);
    const many = computeReadiness([mk("confirmed", "deliverables", "a"), ...open(FEW_DETAILS + 1)], "website");
    expect([many.headline, many.detail, many.level]).toEqual(["Enough for a rough quote", `Settle ${FEW_DETAILS + 1} details before work starts.`, "ready_to_quote"]);
    expect(many.verdict).toBe(`Enough for a rough quote: settle ${FEW_DETAILS + 1} details before starting`);
  });

  it("handles empty and fully confirmed reviews", () => {
    expect(computeReadiness([], "website").level).toBe("empty");
    expect(computeReadiness([mk("confirmed", "budget", "a")], "website")).toMatchObject({ percent: 100, level: "ready" });
  });
});
