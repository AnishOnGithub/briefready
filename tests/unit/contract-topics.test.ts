import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { getChecklist } from "@/lib/checklists";
import { buildQuestions, questionProblems } from "@/lib/questions";
import { mergeChecklist } from "@/lib/merge";
import { PROJECT_TYPES } from "@/lib/schemas";
import type { Label } from "@/lib/types";

const review = async (text: string) => {
  const r = await analyze({ text, projectType: "website" }, { provider: null, now: () => Date.parse("2026-12-21") });
  return (key: string) => r.items.filter((i) => i.checklistField === key);
};

/** Written and labelled before the rules were run on them. */
const CASES: Array<[string, string, Label, string?]> = [
  ["payment_terms", "We need a website. 50% advance and the rest on delivery.", "confirmed", "50% advance and the rest on delivery"],
  ["payment_terms", "New site for our shop. Half upfront, half when it is done.", "confirmed"],
  ["payment_terms", "We can pay in three instalments.", "confirmed"],
  ["payment_terms", "Website chahiye, 30% advance dunga baki kaam ke baad.", "confirmed"],
  ["payment_terms", "We need a website, no advance please, we pay on completion.", "confirmed"],
  ["payment_terms", "Need a site. Payment terms to be discussed.", "unclear"],
  ["payment_terms", "Customers should book a table in advance on the website.", "missing"],
  ["payment_terms", "We need a website where people pay a deposit for their booking.", "missing"],
  ["payment_terms", "Website with online payment. Thanks in advance!", "missing"],
  ["revisions", "We need a website, two rounds of changes included.", "confirmed", "two rounds of changes"],
  ["revisions", "Website for our gym with 3 revisions.", "confirmed"],
  ["revisions", "We want a website and unlimited revisions.", "unclear"],
  ["revisions", "We need a website that shows recent changes to the timetable.", "missing"],
  ["ownership", "We need a website. We want the source code at the end.", "confirmed"],
  ["ownership", "Website please, full ownership of the design.", "confirmed"],
  ["ownership", "We already own the domain for the website.", "missing"],
  ["ownership", "I own a bakery and need a website.", "missing"],
];

describe("payment terms, revisions and ownership", () => {
  it.each(CASES)("%s: %s → %s", async (key, text, label, quote) => {
    const points = (await review(text))(key);
    expect(points.map((p) => p.label)).toEqual([label]);
    if (quote) expect(points[0].quote).toBe(quote);
  });

  it("every project type asks about all three, and only the payment terms block the quote", () => {
    for (const type of PROJECT_TYPES) {
      const fields = getChecklist(type);
      expect(fields.find((f) => f.key === "payment_terms")?.priority, type).toBe(1);
      const revisions = fields.filter((f) => ["revisions", "concepts_revisions"].includes(f.key));
      const ownership = fields.filter((f) => ["ownership", "rights"].includes(f.key));
      expect([revisions.length, ownership.length], type).toEqual([1, 1]);
      for (const f of [...revisions, ...ownership]) expect(questionProblems(f.question)).toEqual([]);
    }
  });

  it("an amount that was given is not asked for again", () => {
    const budget = { id: "b", category: "budget" as const, label: "unclear" as const, text: "Budget given only as “around £5k”", quote: "around £5k", source: "rules" as const, checklistField: "budget" };
    const qs = buildQuestions(mergeChecklist([budget], "website"), "website").map((q) => q.text);
    expect(qs).toContain("Is “around £5k” your ceiling, and can you pay part of it in advance?");
    expect(qs.filter((q) => questionProblems(q).length > 0)).toEqual([]);
  });

  it("once the budget is settled, the shared question makes way for one about the advance alone", () => {
    const budget = { id: "b", category: "budget" as const, label: "unclear" as const, text: "Budget given only as “around £5k”", quote: "around £5k", source: "rules" as const, checklistField: "budget" };
    for (const first of [[budget], []]) {
      const before = buildQuestions(mergeChecklist(first, "website"), "website");
      expect(before.some((q) => /pay part of it/.test(q.text))).toBe(true);
      const after = mergeChecklist([{ ...budget, id: "u", label: "confirmed" as const, text: "Budget: £4,000", source: "user" as const }], "website");
      const texts = buildQuestions(after, "website", before).map((q) => q.text);
      expect(texts.join(" ")).not.toMatch(/ceiling|budget/i);
      expect(texts).toContain("Are you happy to pay part in advance, and the rest in stages or on completion?");
    }
  });
});
