import { describe, expect, it } from "vitest";
import { AnswerCache } from "@/lib/ai/cache";
import { analyze } from "@/lib/analyze";
import { buildBrief } from "@/lib/brief";
import { onlyNamesProject } from "@/lib/main-goal";
import { SYSTEM_PROMPT } from "@/lib/prompt";
import type { ModelOutput } from "@/lib/types";
import { fakeProvider } from "../helpers/ai";

type Item = ModelOutput["items"][number];
const goal = (text: string, quote: string, over: Partial<Item> = {}): Item => ({ ref: "i1", category: "deliverables", label: "confirmed", text, quote, reason: null, checklistField: "purpose", from: "request", ...over });
const review = (text: string, ...items: Item[]) =>
  analyze({ text }, { provider: fakeProvider({ projectType: "website", summary: "", items, questions: [] }), cache: new AnswerCache(), now: () => Date.parse("2026-12-21") });

describe("naming the project is not stating its goal", () => {
  it("keeps the point as Confirmed, but leaves the main goal Missing and asks about it", async () => {
    const r = await review("I need a website for my bakery with a contact form.", goal("A website for a bakery", "website for my bakery"));
    expect(r.items.find((i) => i.quote === "website for my bakery")).toMatchObject({ label: "confirmed", checklistField: undefined, quoteVerified: true });
    expect(r.items.filter((i) => i.checklistField === "purpose").map((i) => i.label)).toEqual(["missing"]);
    expect(r.questions.some((q) => /achieve/.test(q.text))).toBe(true);
    const rows = buildBrief(r.items, r.projectType).sections.flatMap((s) => s.rows);
    expect(rows.find((x) => x.field === "purpose")?.values).toEqual([]);
    expect(rows.flatMap((x) => x.values)).toContain("A website for a bakery");
  });

  it("does the same for a vague name for the project", async () => {
    const r = await review("We might need a website for the club.", goal("Possibly a website", "might need a website", { label: "unclear", reason: "hedged" }));
    expect(r.items.filter((i) => i.checklistField === "purpose").map((i) => i.label)).toEqual(["missing"]);
  });

  it("keeps a goal the client stated", async () => {
    const r = await review("We want a website so that donors can find our reports.", goal("Donors can find the reports", "website so that donors can find our reports"));
    expect(r.items.filter((i) => i.checklistField === "purpose").map((i) => i.label)).toEqual(["confirmed"]);
  });

  it("uses the goal the rules found when the AI only named the project", async () => {
    const r = await review("We want a website for the trust. It is needed so that donors can find our reports.", goal("A website for the trust", "a website for the trust"));
    const found = r.items.filter((i) => i.checklistField === "purpose");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ label: "confirmed", source: "rules" });
    expect(found[0].quote).toContain("donors can find our reports");
  });

  it("tells a name from a goal", () => {
    for (const [text, quote] of [
      ["An app", "Need an app"],
      ["An app for dog walkers", "We're dog walkers and want"],
      ["A website for a plumbing business", "for our plumbing business"],
      ["A website to attract more customers", "website for my bakery"], // the goal is the AI's, not the client's
      ["A website for a coaching centre", "अपने कोचिंग सेंटर के लिए एक वेबसाइट"],
    ])
      expect(onlyNamesProject({ text, quote }), quote).toBe(true);
    for (const [text, quote] of [
      ["A website that brings in more bookings", "a website that gets us more bookings"],
      ["A site to sell candles", "a site to sell our candles"],
      ["Replace the spreadsheets", "a simple CRM instead of spreadsheets"],
      ["The goal is fewer phone calls", "Our goal is fewer phone calls"],
      ["Customers can order without calling", "let customers order without calling"],
      ["A website to get more students", "वेबसाइट से ज़्यादा छात्र चाहिए"],
    ])
      expect(onlyNamesProject({ text, quote }), quote).toBe(false);
  });
});

describe("the prompt", () => {
  it("says what a main goal is, and no example files a project's name under it", () => {
    expect(SYSTEM_PROMPT).toMatch(/purpose.*(why|result)/i);
    const examples = SYSTEM_PROMPT.split("\n").filter((l) => l.includes('"checklistField":"purpose"'));
    expect(examples.length).toBeGreaterThan(0);
    for (const l of examples) expect(l).toContain('"label":"missing"');
  });
});
