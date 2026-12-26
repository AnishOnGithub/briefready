import { describe, expect, it } from "vitest";
import { mergeChecklist } from "@/lib/merge";
import { buildQuestions, questionProblems } from "@/lib/questions";
import type { ClientQuestion, ReviewItem } from "@/lib/types";

const point = (id: string, over: Partial<ReviewItem>): ReviewItem => ({ id, category: "constraints", label: "confirmed", text: id, source: "model", ...over });
const SIMPLE = point("simple", { label: "unclear", quote: "Should be simple", checklistField: "brand_refs" });
const LOGO = point("logo", { quote: "already have a logo", checklistField: "brand_refs" });
const ASKS_LOGO = /\bhave\b.*\blogo\b/i;
const ask = (items: ReviewItem[], type: "mobile_app" | "website", model: ClientQuestion[] = []) => buildQuestions(mergeChecklist(items, type), type, model);

describe("a client who has a logo is not asked whether they have one", () => {
  it.each(["mobile_app", "website"] as const)("%s: also when the look is still vague", (type) => {
    const qs = ask([SIMPLE, LOGO], type);
    expect(qs.filter((q) => ASKS_LOGO.test(q.text))).toEqual([]);
    // the vague look is still asked about
    expect(qs.some((q) => q.resolves.includes("simple"))).toBe(true);
    for (const q of qs) expect(questionProblems(q.text), q.text).toEqual([]);
  });

  it("drops such a question from the AI", () => {
    const qs = ask([SIMPLE, LOGO], "mobile_app", [{ id: "a", priority: 2, text: "Do you already have a logo and brand colours?", resolves: ["simple"] }]);
    expect(qs.filter((q) => ASKS_LOGO.test(q.text))).toEqual([]);
  });

  it("still asks when no logo was mentioned", () => {
    expect(ask([], "website").some((q) => ASKS_LOGO.test(q.text))).toBe(true);
  });
});
