import { describe, expect, it } from "vitest";
import { buildExample } from "@/lib/example";
import { buildResult, runRules } from "@/lib/pipeline";
import { EXAMPLE_REQUEST } from "@/lib/samples";

/** The panel beside the headline may only show what the app would say about the same text. */
describe("the example beside the headline", () => {
  const example = buildExample();
  const review = buildResult({ sources: { request: EXAMPLE_REQUEST }, rules: runRules(EXAMPLE_REQUEST), mode: "rules_only", startedAt: 0 });
  const marks = example.lines.flatMap((l) => l.marks.map((m) => ({ ...m, quote: l.text.slice(m.start, m.end) })));

  it("keeps the whole request, in order", () => expect(example.lines.map((l) => l.text).join("")).toBe(EXAMPLE_REQUEST));

  it("marks the phrases the review quotes, with the review's labels", () => {
    const quoted = review.items.filter((i) => i.span).map((i) => `${i.label}|${i.quote}`).sort();
    expect(marks.map((m) => `${m.label}|${m.quote}`).sort()).toEqual(quoted);
    expect(marks.map((m) => m.tag)).toEqual(["Confirmed", "Confirmed", "Unclear: approximate figure", "Unclear: a festival, not a date", "Unclear: ‘modern’ is a taste, not a spec"]);
  });

  it("lists topics the review found missing, and one of its questions", () => {
    expect(example.missing).toEqual(["pages", "content", "hosting"]);
    for (const field of ["pages", "content_owner", "hosting_domain"]) expect(review.items.find((i) => i.checklistField === field)?.label).toBe("missing");
    expect(review.questions.map((q) => q.text)).toContain(example.question);
  });
});
