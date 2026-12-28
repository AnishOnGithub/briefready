import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { buildBrief, briefToText } from "@/lib/brief";
import { getChecklist } from "@/lib/checklists";
import { mergeChecklist } from "@/lib/merge";
import type { ReviewItem } from "@/lib/types";
import { fakeProvider } from "../helpers/ai";

const NOW = () => Date.parse("2026-12-28T12:00:00Z");
const TEXT = "A website for my bakery with a contact form. Launch by 15 March please.";

describe("a year the client did not give", () => {
  const model = (label: "confirmed" | "unclear", text: string) =>
    fakeProvider({ projectType: "website", items: [{ ref: "a", category: "timeline", label, text, quote: "Launch by 15 March", reason: label === "unclear" ? "No year" : null, checklistField: "deadline", from: "request" }], questions: [] });

  it.each([
    ["quick check", null],
    ["an AI review that calls it unclear", model("unclear", "Launch by 15 March 2027")],
    ["an AI review that calls it confirmed", model("confirmed", "Launch by 15 March 2027")],
  ])("is marked on the point and in the brief: %s", async (_, provider) => {
    const r = await analyze({ text: TEXT }, { provider, now: NOW });
    const point = r.items.find((i) => i.checklistField === "deadline")!;
    expect(`${point.text} ${point.reason ?? ""}`).toContain("15 March 2027 (year assumed)");
    expect(`${point.text} ${point.reason ?? ""}`.match(/2027(?! \(year assumed\))/)).toBeNull();
    const brief = buildBrief(r.items, r.projectType);
    for (const out of [briefToText(brief, "plain"), briefToText(brief, "markdown")]) expect(out).toContain("15 March 2027 (year assumed)");
  });

  it("is not marked when the client gave it", async () => {
    const r = await analyze({ text: TEXT.replace("15 March", "15 March 2027") }, { provider: null, now: NOW });
    expect(JSON.stringify(r)).not.toContain("year assumed");
  });
});

describe("one main goal point", () => {
  const goal = (over: Partial<ReviewItem>): ReviewItem => ({ id: "g", category: "deliverables", label: "missing", text: "Main goal", reason: "Not stated", source: "model", ...over });
  const goals = (items: ReviewItem[]) => mergeChecklist(items, "website").filter((i) => i.checklistField === "purpose" || /goal|purpose/i.test(i.text));

  it.each(["Main goal", "Goal of the website", "Project objectives", "Purpose of the site"])("“%s” from the AI is the checklist’s goal", (text) => {
    for (const category of ["deliverables", "constraints", "acceptance"] as const) expect(goals([goal({ text, category })])).toHaveLength(1);
  });
  it("two from the AI become one", () => expect(goals([goal({ checklistField: "purpose" }), goal({ id: "h", text: "Project purpose" })])).toHaveLength(1));
  it.each(["online_store", "content"] as const)("%s has no such topic, so the AI’s missing goal is dropped", (type) => {
    for (const text of ["Main goal", "Main purpose"]) expect(mergeChecklist([goal({ text })], type).some((i) => i.source === "model")).toBe(false);
  });
  it("a stated goal leaves no missing one", () => {
    const stated = goal({ id: "s", label: "confirmed", text: "Get more bookings", quote: "to get more bookings", checklistField: "purpose" });
    expect(goals([stated, goal({})]).map((i) => i.id)).toEqual(["s"]);
  });
  it("other points that mention a goal stay", () => {
    const other = goal({ text: "Monthly sales goal for the ads", category: "acceptance" });
    expect(mergeChecklist([other], "website")).toContainEqual(other);
  });
});

it("explains CMS where it names it", () => {
  expect(getChecklist("website").find((f) => f.key === "cms")!.missing).toBe("CMS (editing tool)");
});
