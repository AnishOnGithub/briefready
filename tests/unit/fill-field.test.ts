import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { briefToText, buildBrief, buildSummary, TBC } from "@/lib/brief";
import { carryOver, fillField, removePoint, toDeleted } from "@/lib/carry-over";
import { mergeChecklist } from "@/lib/merge";
import { buildQuestions } from "@/lib/questions";
import type { ReviewItem } from "@/lib/types";
import { loadFixtures } from "@/scripts/fixtures";

const GYM = loadFixtures().find((f) => f.id === "47-gym-app")!.text;
const NOW = () => Date.parse("2026-12-21");
const items = async (text = GYM, reply?: string) => (await analyze({ text, reply }, { provider: null, now: NOW })).items;
const row = (its: ReviewItem[], key: string) => buildBrief(its, "mobile_app").sections.flatMap((s) => s.rows).find((r) => r.field === key)!;
const of = (its: ReviewItem[], key: string) => its.filter((i) => i.checklistField === key);
const fill = (its: ReviewItem[], field: string | undefined, category: ReviewItem["category"], text: string) => fillField(its, { id: `u-${field}`, field, category, text }, "mobile_app");

describe("filling in a “To be confirmed” field of the brief", () => {
  it("makes a Confirmed point added by the user, in place of the Missing one", async () => {
    const before = await items();
    expect(row(before, "acceptance").values).toEqual([]);
    const after = fill(before, "acceptance", "acceptance", "  Owner signs off after a two-week trial ");
    expect(of(after, "acceptance")).toEqual([expect.objectContaining({ label: "confirmed", source: "user", category: "acceptance", text: "Sign-off criteria: Owner signs off after a two-week trial" })]);
    // The row shows the answer without repeating its own name.
    expect(row(after, "acceptance").values).toEqual(["Owner signs off after a two-week trial (added by you)"]);
    expect(briefToText(buildBrief(after, "mobile_app"), "plain")).toContain("- Sign-off criteria: Owner signs off after a two-week trial (added by you)");
    expect(buildSummary(after, "mobile_app")).not.toContain(TBC);
  });

  it("settles what was unclear about that topic, so it is not asked any more", async () => {
    const before = await items();
    expect(of(before, "budget").map((i) => i.label)).toEqual(["unclear"]);
    const after = fill(before, "budget", "budget", "₹3 lakh, fixed");
    expect(of(after, "budget").map((i) => [i.label, i.source])).toEqual([["confirmed", "user"]]);
    expect(buildQuestions(after, "mobile_app").map((q) => q.text).join()).not.toMatch(/ceiling|budget/i);
  });

  it("keeps hedged features: each one is a decision of its own", async () => {
    const before = await items("I need an app. Maybe a photo gallery.");
    expect(before.some((i) => i.feature === "gallery" && i.label === "unclear")).toBe(true);
    const after = fill(before, "core_features", "features", "Members book classes");
    expect(after.some((i) => i.feature === "gallery" && i.label === "unclear")).toBe(true);
  });

  it("works for a section without checklist topics, and ignores an empty answer", async () => {
    const before = await items();
    const after = fill(before, undefined, "constraints", "Must work offline");
    expect(after.at(-1)).toMatchObject({ text: "Must work offline", label: "confirmed", source: "user", category: "constraints" });
    expect(fill(before, "budget", "budget", "   ")).toBe(before);
  });

  it("deleting the added point brings back what it settled", async () => {
    const before = await items();
    const after = fill(before, "budget", "budget", "₹3 lakh");
    const undone = removePoint(after, "u-budget", { original: before, deleted: [], type: "mobile_app" });
    expect(of(undone, "budget")).toEqual(of(before, "budget"));
    const gone = of(before, "budget")[0];
    expect(of(removePoint(after, "u-budget", { original: before, deleted: [toDeleted(gone)], type: "mobile_app" }), "budget")).toEqual([]);
  });

  it("survives a new analysis; only a clear answer in the client's reply replaces it", async () => {
    const before = await items();
    const previous = fill(before, "budget", "budget", "₹3 lakh");
    const again = carryOver({ previous, next: await items(), deleted: [], type: "mobile_app", request: GYM });
    expect(of(again, "budget").map((i) => i.source)).toEqual(["user"]);
    const vague = "Something around ₹4 lakh maybe.";
    expect(of(carryOver({ previous, next: await items(GYM, vague), deleted: [], type: "mobile_app", request: GYM, reply: vague }), "budget").some((i) => i.source === "user")).toBe(true);
    const clear = "Our budget is ₹4,00,000.";
    expect(of(carryOver({ previous, next: await items(GYM, clear), deleted: [], type: "mobile_app", request: GYM, reply: clear }), "budget").map((i) => [i.origin, i.label])).toEqual([["reply", "confirmed"]]);
  });

  it("an AI-made Missing entry does not come back either", () => {
    const missing: ReviewItem = { id: "m1", category: "acceptance", label: "missing", text: "Acceptance", source: "model", checklistField: "acceptance" };
    const after = fill(mergeChecklist([missing], "mobile_app"), "acceptance", "acceptance", "Owner signs off");
    expect(of(after, "acceptance").map((i) => i.source)).toEqual(["user"]);
    expect(of(carryOver({ previous: after, next: mergeChecklist([missing], "mobile_app"), deleted: [], type: "mobile_app", request: "x" }), "acceptance").map((i) => i.source)).toEqual(["user"]);
  });
});
