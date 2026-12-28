import { describe, expect, it } from "vitest";
import { AnswerCache } from "@/lib/ai/cache";
import { analyze } from "@/lib/analyze";
import { buildSummary } from "@/lib/brief";
import { buildUserPrompt } from "@/lib/prompt";
import { questionForItem, questionProblems } from "@/lib/questions";
import { verifyQuotes } from "@/lib/quote-check";
import { runRules } from "@/lib/rules";
import type { ModelItem, ModelOutput, ProjectType, ReviewItem } from "@/lib/types";
import { loadFixtures } from "@/scripts/fixtures";
import { fakeProvider } from "../helpers/ai";

const REF = new Date("2026-12-21T12:00:00Z");
const GYM = loadFixtures().find((f) => f.id === "47-gym-app")!.text;
const review = (text: string, out: ModelOutput | null = null, projectType?: ProjectType) => analyze({ text, projectType }, { provider: out && fakeProvider(out), cache: new AnswerCache(), now: () => REF.getTime() });
const point = (o: Partial<ReviewItem>): ReviewItem => ({ id: "p", category: "budget", label: "confirmed", text: "A point", source: "model", ...o });

describe("“Quote not found” is said once", () => {
  it("stays the same however often the quotes are checked", () => {
    const sources = { request: "A website." };
    const once = verifyQuotes([point({ quote: "an online shop with stock control", reason: "Scope is open" })], sources).items;
    const twice = verifyQuotes(once, sources).items;
    expect(twice).toEqual(once);
    // The badge says it; the reason keeps to the reason.
    expect(once[0]).toMatchObject({ quoteVerified: false, label: "unclear", reason: "Scope is open" });
  });
});

describe("the summary counts what it leaves out", () => {
  const texts = (n: number, category: ReviewItem["category"]) => Array.from({ length: n }, (_, k) => point({ id: `${category}${k}`, category, text: `${category} ${k}` }));

  it("says nothing more when every confirmed point is shown", () => {
    expect(buildSummary(texts(2, "content_responsibilities"), "mobile_app")).not.toContain("more)");
    expect(buildSummary(texts(2, "features"), "mobile_app")).not.toContain("more)");
  });

  it("counts exactly the ones not shown", () => {
    for (const items of [texts(5, "technical"), texts(5, "features"), [...texts(1, "budget"), ...texts(3, "technical")]]) {
      const s = buildSummary(items, "mobile_app");
      const shown = items.filter((i) => s.includes(i.text)).length;
      const more = Number(s.match(/\(\+(\d+) more\)/)?.[1] ?? 0);
      expect(shown + more, s).toBe(items.length);
    }
  });
});

describe("dates get a reason about the date", () => {
  const dates = (items: ReviewItem[]) => items.filter((i) => i.checklistField === "deadline" && /\d/.test(i.quote ?? ""));
  const FIRM = /confirm whether 15 March 2027 \(year assumed\) is a firm deadline/;

  it("in the rule-based review", async () => {
    expect(dates((await review(GYM)).items)[0].reason).toMatch(FIRM);
    expect(dates((await review("A website, live before 15 March.")).items)[0].reason).toMatch(FIRM);
    expect(dates((await review("A website, hopefully live by 1 March 2027.")).items)[0].reason).toMatch(/confirm whether 1 March 2027 is a firm deadline/);
  });

  it("in the AI review, whatever reason the AI gave, and also when it called a hedged date Confirmed", async () => {
    const item = (o: Partial<ModelItem>): ModelItem => ({ ref: "i1", category: "timeline", label: "unclear", text: "Target launch before March 15", quote: "ideally before March 15", reason: "'ideally' leaves it undecided whether this is in scope", checklistField: "deadline", from: "request", ...o });
    const out = (i: ModelItem): ModelOutput => ({ projectType: "mobile_app", summary: "", items: [i], questions: [] });
    expect(dates((await review(GYM, out(item({})))).items)[0].reason).toMatch(FIRM);
    const sure = (await review(GYM, out(item({ label: "confirmed", quote: "before March 15", reason: null })))).items;
    expect(sure.map((i) => i.reason ?? "").filter((r) => /in scope/.test(r))).toEqual([]);
  });

  it("in the highlights and in what the AI is told", () => {
    const rules = runRules(GYM, REF);
    expect(rules.vague.find((v) => v.term.toLowerCase() === "ideally")!.why).toMatch(/date/);
    expect(buildUserPrompt({ text: GYM, rulesType: rules.projectType, vague: rules.vague })).not.toContain("undecided whether this is in scope");
    expect(runRules("Maybe a blog. Live by 15 March 2027.", REF).vague[0].why).toMatch(/scope/);
  });

  it("asks whether the date is firm instead of which year it is", async () => {
    const [d] = dates((await review(GYM)).items);
    const q = questionForItem(d, "mobile_app");
    expect(q).toMatch(/^Is 15 March \d{4} a firm deadline/);
    expect(questionProblems(q)).toEqual([]);
  });
});

it("asks about the date the client gave, not about “ASAP” next to it", async () => {
  const { buildQuestions } = await import("@/lib/questions");
  const d = (id: string, quote: string) => point({ id, category: "timeline", label: "unclear", checklistField: "deadline", quote, text: quote });
  const qs = buildQuestions([d("a", "ASAP"), d("b", "ideally before March 15")], "mobile_app");
  expect(qs).toHaveLength(1);
  expect(qs[0].text).toMatch(/^Is 15 March/);
  expect(qs[0].resolves).toEqual(["a", "b"]);
});

describe("the rules name the project properly", () => {
  const title = async (text: string, type?: ProjectType) => {
    const r = await review(text, null, type);
    const i = r.items.find((x) => x.category === "deliverables" && x.label === "confirmed" && !x.checklistField)!;
    expect(text.slice(i.span!.start, i.span!.end)).toBe(i.quote);
    return [i.text, i.quote];
  };

  it.each([
    [GYM, "Mobile app for a gym", "app for my gym"],
    ["We need a website for our yoga studio, with prices.", "Website for a yoga studio", "website for our yoga studio"],
    ["Looking for a landing page for the annual charity run.", "Landing page for the annual charity run", "landing page for the annual charity run"],
    ["We run a small bakery and need a modern website.", "Website for a small bakery", "a small bakery and need a modern website"],
    ["I need an app for our members.", "Mobile app for members", "app for our members"],
    ["We need a website for an art school and a blog.", "Website for an art school", "website for an art school"],
    ["Need a website for the summer.", "Website", "website"],
    ["Can you build an app? It should work on iPhone.", "Mobile app", "app"],
    ["Website for my dad's shop please.", "Website", "Website"],
  ])("%s", async (text, name, quote) => {
    expect(await title(text)).toEqual([name, quote]);
  });

  it("never says “Project: …” on any test request", async () => {
    for (const f of loadFixtures()) for (const i of (await review(f.text)).items) expect(i.text).not.toMatch(/^Project: /);
  });
});
