import { describe, expect, it } from "vitest";
import { buildQuestions, MAX_QUESTIONS, MAX_WORDS, priorityOf, wordCount } from "@/lib/questions";
import { mergeChecklist } from "@/lib/merge";
import { PROJECT_TYPES } from "@/lib/schemas";
import type { ReviewItem } from "@/lib/types";

const base: ReviewItem[] = [
  { id: "u1", category: "timeline", label: "unclear", text: "Timing described only as quickly", quote: "quickly", source: "rules", checklistField: "deadline" },
];

describe("buildQuestions", () => {
  it("returns at most 8, P1 first, all within the word limit", () => {
    for (const type of PROJECT_TYPES) {
      const qs = buildQuestions(mergeChecklist(base, type), type);
      expect(qs.length).toBeLessThanOrEqual(MAX_QUESTIONS);
      expect(qs.every((q) => wordCount(q.text) <= MAX_WORDS)).toBe(true);
      const prios = qs.map((q) => q.priority);
      expect([...prios].sort()).toEqual(prios);
    }
  });

  it("covers every P1/P2 open item for every project type", () => {
    for (const type of PROJECT_TYPES) {
      const items = mergeChecklist(base, type);
      const qs = buildQuestions(items, type);
      const covered = new Set(qs.flatMap((q) => q.resolves));
      const blocking = items.filter((i) => i.label !== "confirmed" && priorityOf(i, type) <= 2);
      expect(blocking.filter((i) => !covered.has(i.id))).toEqual([]);
    }
  });

  it("asks about a vague word in plain language", () => {
    const qs = buildQuestions(base, "website");
    expect(qs[0].text).toContain("quickly");
    expect(qs[0].resolves).toEqual(["u1"]);
  });

  it("keeps good model questions and drops ones that are too long or resolve nothing open", () => {
    const qs = buildQuestions(base, "website", [
      { id: "m1", priority: 3, text: "What date do you need the site live by?", resolves: ["u1"] },
      { id: "m2", priority: 1, text: "word ".repeat(25), resolves: ["u1"] },
      { id: "m3", priority: 1, text: "Unrelated?", resolves: ["nope"] },
    ]);
    expect(qs.map((q) => q.text)).toEqual(["What date do you need the site live by?"]);
    expect(qs[0].priority).toBe(1); // priority comes from the item, not the model's guess
  });

  it("drops questions once their items are confirmed", () => {
    const confirmed = base.map((i) => ({ ...i, label: "confirmed" as const }));
    expect(buildQuestions(confirmed, "website")).toEqual([]);
  });
});
