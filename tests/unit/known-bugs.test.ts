import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { buildResult, runRules } from "@/lib/pipeline";
import type { AnalysisResult, ModelOutput } from "@/lib/types";

/**
 * One test per known bug, all through the public pipeline without a model.
 * `it.fails` marks a bug that is still open; the fix turns it into a plain `it`.
 */
const NOW = Date.parse("2026-12-25T12:00:00Z");
const review = (text: string, reply?: string) => analyze({ text, reply }, { aiConfigured: false, now: () => NOW });
const field = (r: AnalysisResult, key: string) => r.items.filter((i) => i.checklistField === key);
const labels = (r: AnalysisResult, key: string) => field(r, key).map((i) => i.label);

const trigramsRepeat = (q: string) => {
  const w = q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  return w.slice(0, -2).some((_, i) => {
    const t = w.slice(i, i + 3).join(" ");
    return seen.has(t) || !seen.add(t);
  });
};

describe("budget", () => {
  it.fails("'Budget around 3 lakh' is Unclear, not Missing", async () => {
    const r = await review("We need a website for our cafe. Budget around 3 lakh.");
    expect(labels(r, "budget")).toEqual(["unclear"]);
    expect(field(r, "budget")[0].quote).toContain("around 3 lakh");
  });

  it.fails.each(["2–3 lakh", "Rs. 40,000", "50k", "under 1L"])("a clear figure is Confirmed: Budget is %s", async (amount) => {
    const r = await review(`We need a website for our cafe. Budget is ${amount}.`);
    expect(labels(r, "budget")).toEqual(["confirmed"]);
    expect(field(r, "budget")[0].quote).toContain(amount);
  });

  it.fails("'₹2 lakh' is not read as ₹2", async () => {
    const r = await review("We need a website for our cafe. Our budget is ₹2 lakh.");
    expect(field(r, "budget").map((i) => i.quote)).toEqual(["₹2 lakh"]);
  });

  it.fails("a range is one budget, not two", async () => {
    const r = await review("We need a website for our cafe. Budget is ₹50,000 to ₹80,000.");
    expect(field(r, "budget").map((i) => i.quote)).toEqual(["₹50,000 to ₹80,000"]);
  });
});

describe("dates", () => {
  it.fails("'March 15' means 15 March of the coming year, never the year 2015", () => {
    const [d] = runRules("Live before March 15.", new Date(NOW)).dates;
    expect(d.iso).toBe("2027-03-15");
  });
});

describe("rule-based questions", () => {
  it.fails.each([
    "We need a website for our cafe.",
    "We need a mobile app for our members.",
    "We need a web app for our school.",
    "We need a logo for our bakery.",
    "We need blog posts for our firm.",
  ])("read naturally: %s", async (text) => {
    const r = await review(text);
    for (const { text: q } of r.questions) {
      expect(q).not.toMatch(/your who|tell us about your/i);
      expect(q.endsWith("?")).toBe(true);
      expect(q.split(/\s+/).length).toBeLessThanOrEqual(20);
      expect(trigramsRepeat(q)).toBe(false);
    }
  });
});

describe("features", () => {
  const text = "We need a mobile app for our gym. Members can book classes and track their workouts.";

  it.fails("each feature in a list is its own point", async () => {
    const quotes = (await review(text)).items.filter((i) => i.category === "features" && i.label === "confirmed").map((i) => i.quote);
    expect(quotes).toEqual(["book classes", "track their workouts"]);
  });

  it.fails("'members' alone does not create a User accounts point", async () => {
    const r = await review("We need a mobile app for our members.");
    expect(labels(r, "accounts")).toEqual(["missing"]);
  });
});

describe("platforms", () => {
  it.fails("'iOS and Android' is Confirmed with the whole phrase as its quote", async () => {
    const r = await review("We need an app for our gym. It should work on iOS and Android.");
    expect(field(r, "platforms").map((i) => [i.label, i.quote])).toEqual([["confirmed", "iOS and Android"]]);
  });
});

describe("client reply without the model", () => {
  it.fails("reads the amount, feature, pages and festival date", async () => {
    const r = await review("We need a website for our cafe.", "Budget is 2–3 lakh, we need online booking and 5 pages. Before Diwali please.");
    const fromReply = r.items.filter((i) => i.origin === "reply").map((i) => [i.checklistField, i.label]);
    expect(fromReply).toContainEqual(["budget", "confirmed"]);
    expect(fromReply).toContainEqual(["features", "confirmed"]);
    expect(fromReply).toContainEqual(["pages", "confirmed"]);
    expect(fromReply).toContainEqual(["deadline", "unclear"]);
    for (const key of ["budget", "features", "pages", "deadline"]) expect(labels(r, key)).not.toContain("missing");
  });
});

describe("point ids", () => {
  it.fails("the same point keeps its id when the model returns points in another order", () => {
    const text = "We need a website with a contact form and a blog.";
    const item = (ref: string, quote: string): ModelOutput["items"][number] => ({ ref, category: "features", label: "confirmed", text: quote, quote, reason: null, checklistField: "features", from: "request" });
    const run = (items: ModelOutput["items"]) =>
      buildResult({ sources: { request: text }, rules: runRules(text, new Date(NOW)), mode: "full", modelOutput: { projectType: "website", summary: "", items, questions: [] }, startedAt: NOW, now: () => NOW });
    const idOf = (r: AnalysisResult, quote: string) => r.items.find((i) => i.quote === quote)!.id;
    const a = run([item("i1", "contact form"), item("i2", "blog")]);
    const b = run([item("i1", "blog"), item("i2", "contact form")]);
    expect(idOf(b, "blog")).toBe(idOf(a, "blog"));
    expect(idOf(b, "contact form")).toBe(idOf(a, "contact form"));
  });
});
