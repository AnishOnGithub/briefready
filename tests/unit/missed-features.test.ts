import { describe, expect, it } from "vitest";
import { AnswerCache } from "@/lib/ai/cache";
import { analyze } from "@/lib/analyze";
import { findQuoteSpans, reanchorQuote, verifyQuotes } from "@/lib/quote-check";
import { buildQuestions, questionProblems } from "@/lib/questions";
import { SYSTEM_PROMPT } from "@/lib/prompt";
import { ModelOutputSchema } from "@/lib/schemas";
import type { AnalysisResult, ModelOutput, ReviewItem } from "@/lib/types";
import { loadFixtures } from "@/scripts/fixtures";
import { recallProblems, runFixture } from "@/scripts/run";
import { fakeProvider, recordedOutput } from "../helpers/ai";

const ID = "47-gym-app";
const GYM = loadFixtures().find((f) => f.id === ID)!;
const run = (out: ModelOutput | null, text = GYM.text, reply?: string): Promise<AnalysisResult> =>
  analyze({ text, reply }, { provider: out && fakeProvider(out), cache: new AnswerCache(), now: () => Date.parse("2026-12-21") });
const words = (text: string, quote: string) => {
  const s = reanchorQuote(text, quote);
  return s && text.slice(s.start, s.end);
};
const answer = (over: Partial<ModelOutput>): ModelOutput => ({ projectType: "mobile_app", summary: "", items: [], questions: [], ...over });

describe("a quote that is slightly off is matched to the client's real words", () => {
  it("puts back a dropped word", () => {
    expect(words(GYM.text, "an app for my gym so members can book classes and track workouts")).toBe("an app for my gym so members can book classes and track their workouts");
    expect(words(GYM.text, "track workouts")).toBe("track their workouts");
  });

  it("allows small changes: a swapped small word, a plural, a corrected typo", () => {
    expect(words("We need an app for our gym members", "app for the gym member")).toBe("app for our gym members");
    expect(words("Clients should recieve a weekly report by email", "Clients should receive a weekly report")).toBe("Clients should recieve a weekly report");
  });

  it("refuses a different amount, date, negation, hedge, name or order", () => {
    const text = "We do not need a blog on the new site for the shop. Maybe we want online payments with PayPal for the shop orders. Budget is about 3 lakh for the whole project, live before March 15 next year.";
    for (const q of [
      "Budget is about 5 lakh for the whole project",
      "Budget is 3 lakh for the whole project",
      "for the whole project, live before March 25 next year",
      "for the whole project, live before May 15 next year",
      "We do need a blog on the new site for the shop",
      "we want online payments with Stripe for the shop orders",
      "shop orders the for PayPal with payments online want we",
    ])
      expect(words(text, q), q).toBeNull();
  });

  it("needs about 85% of the words, and never joins two messages", () => {
    expect(words(GYM.text, "members can book a personal trainer and track workouts")).toBeNull();
    const text = "members can book classes\n\nand track their workouts";
    expect(reanchorQuote(text, "members can book classes and track workouts", [{ id: "m1", start: 0, end: 24 }, { id: "m2", start: 26, end: text.length }])).toBeNull();
  });

  it("keeps the label and shows the real words", () => {
    const item: ReviewItem = { id: "i1", category: "deliverables", label: "confirmed", text: "x", source: "model", quote: "track workouts" };
    const [i] = verifyQuotes([item], { request: GYM.text }).items;
    expect(i).toMatchObject({ label: "confirmed", quote: "track their workouts", quoteVerified: true });
    expect(GYM.text.slice(i.span!.start, i.span!.end)).toBe(i.quote);
    expect(findQuoteSpans(GYM.text, "track workouts")).toEqual([]);
  });
});

describe("the gym request, with the answer that lost its features", () => {
  it("both features are Confirmed, and Core features is not Missing", async () => {
    const r = await run(recordedOutput(ID));
    const label = (quote: string) => r.items.filter((i) => i.category === "features" && i.quote === quote).map((i) => i.label);
    expect(label("book classes")).toEqual(["confirmed"]);
    expect(label("track their workouts")).toEqual(["confirmed"]);
    expect(r.items.filter((i) => i.checklistField === "core_features" && i.label === "missing")).toEqual([]);
    expect(r.items.find((i) => i.text.startsWith("An app for a gym"))).toMatchObject({ label: "confirmed", quoteVerified: true });
    expect(r.items.some((i) => i.downgraded)).toBe(false);
  });

  it("adds the date the AI skipped", async () => {
    const r = await run(recordedOutput(ID));
    expect(r.items.filter((i) => i.checklistField === "deadline").map((i) => i.quote)).toEqual(expect.arrayContaining(["ASAP", "before March 15"]));
  });

  it("asks what else the app should do, not for the features already given", async () => {
    for (const r of [await run(recordedOutput(ID)), await run(null)]) {
      const qs = r.questions.map((q) => q.text);
      expect(qs).toContain("Besides booking classes and tracking workouts, what else should the app do?");
      expect(qs.join(" ")).not.toMatch(/main things/);
    }
  });

  it("the AI review finds at least the features the rules find, on every request", async () => {
    const id = GYM.id;
    const hand = await runFixture(GYM, recordedOutput(id));
    const rules = await runFixture(GYM, null);
    expect(recallProblems([hand], [rules])).toEqual([]);
    const worse = { ...hand, score: { ...hand.score, features: hand.score.features.map((f) => ({ ...f, got: "missing" as const })) } };
    expect(recallProblems([worse], [rules])).toEqual([expect.stringContaining(`${id}: book classes`), expect.stringContaining("track their workouts")]);
  });
});

describe("safety net: the AI review is never worse than the rules", () => {
  it("keeps every point the rules found when the AI returns nothing", async () => {
    const [ai, rules] = [await run(answer({})), await run(null)];
    const found = (r: AnalysisResult) => r.items.filter((i) => i.label !== "missing").map((i) => `${i.label} ${i.quote}`).sort();
    expect(found(ai)).toEqual(found(rules));
  });

  it("does not repeat what the AI already covers", async () => {
    const quotes: Array<[string, string, string]> = [["features", "core_features", "members can book classes"], ["features", "core_features", "track their workouts"], ["deliverables", "platforms", "work on iOS and Android"]];
    const items = quotes.map(([category, checklistField, quote], n) => ({ ref: `i${n}`, category: category as "features", checklistField, quote, label: "confirmed" as const, text: quote, reason: null, from: "request" as const }));
    const r = await run(answer({ items }));
    expect(r.items.filter((i) => i.label !== "missing" && ["core_features", "platforms"].includes(i.checklistField ?? "")).map((i) => i.source)).toEqual(["model", "model", "model"]);
  });

  it("replaces an AI “Missing” with what the rules found, and says so", async () => {
    const r = await run(answer({ items: [{ ref: "i1", category: "deliverables", label: "missing", text: "Platforms", quote: null, reason: "Not stated", checklistField: "platforms", from: "request" }] }));
    const p = r.items.filter((i) => i.checklistField === "platforms");
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ label: "confirmed", quote: "iOS and Android", check: { kind: "missed" } });
  });

  it("covers the client's reply too", async () => {
    const r = await run(answer({}), "I need an app for my gym.", "Members can book classes and pay online. It should be on iOS and Android.");
    const reply = r.items.filter((i) => i.origin === "reply").map((i) => i.quote);
    expect(reply).toEqual(expect.arrayContaining(["book classes", "iOS and Android"]));
  });
});

describe("questions never ask for something already confirmed", () => {
  const item = (o: Partial<ReviewItem>): ReviewItem => ({ id: "x", category: "features", label: "confirmed", text: "A point", source: "model", ...o });
  const open = item({ id: "acc", category: "acceptance", label: "missing", text: "Acceptance", checklistField: "acceptance" });
  const ask = (items: ReviewItem[], text: string) => buildQuestions([...items, open], "mobile_app", [{ id: "q", priority: 1, text, resolves: ["acc"] }]).map((q) => q.text);

  it("drops an AI question about a settled topic", () => {
    const platforms = item({ id: "p", category: "deliverables", checklistField: "platforms", quote: "iOS and Android" });
    expect(ask([platforms], "Should the app run on iOS, Android or both?")).not.toContain("Should the app run on iOS, Android or both?");
    const budget = item({ id: "b", category: "budget", checklistField: "budget", quote: "£900" });
    expect(ask([budget], "What is your budget for the app?")).not.toContain("What is your budget for the app?");
    const booking = item({ id: "f", checklistField: "core_features", quote: "members can book classes" });
    expect(ask([booking], "Should members be able to book classes in the app?")).not.toContain("Should members be able to book classes in the app?");
  });

  it("still asks about a topic that is only partly settled", () => {
    const items = [item({ id: "d1", category: "timeline", label: "unclear", checklistField: "deadline", quote: "soon" })];
    const qs = buildQuestions([...items, open], "mobile_app", [{ id: "q", priority: 1, text: "When do you need the app finished by?", resolves: ["d1"] }]);
    expect(qs[0].text).toBe("When do you need the app finished by?");
  });

  it("names the confirmed features in good English", () => {
    const f = (quote: string, n: number) => item({ id: `f${n}`, checklistField: "features", quote, text: quote });
    const besides = (...quotes: string[]) => buildQuestions([...quotes.map(f), open], "website").find((q) => q.text.startsWith("Besides"))?.text;
    expect(besides("Members can log in", "swap shifts")).toBe("Besides logging in and swapping shifts, what else should the site do?");
    expect(besides("Should have a contact form")).toBe("Besides the contact form, what else should the site do?");
    expect(besides("push notifications", "see their orders", "pay online")).toBe("Besides the push notifications, seeing orders and paying online, what else should the site do?");
    for (const q of [besides("manage bookings", "submit forms")!]) expect(questionProblems(q)).toEqual([]);
  });

  it("asks nothing more once everything is confirmed", () => {
    expect(buildQuestions([item({ quote: "book classes" })], "mobile_app")).toEqual([]);
  });
});

describe("the prompt asks for quotes that are easy to copy exactly", () => {
  const examples = SYSTEM_PROMPT.split(/^Example /m).slice(1).map((e) => ({
    source: e.match(/<client_request>\n([\s\S]*?)\n<\/client_request>/)![1],
    output: ModelOutputSchema.parse(JSON.parse(e.slice(e.indexOf("\n{") + 1).trim())),
  }));

  it("states the rules", () => {
    expect(SYSTEM_PROMPT).toMatch(/2 to 8 words/);
    expect(SYSTEM_PROMPT).toMatch(/one item per feature/i);
    expect(SYSTEM_PROMPT).toMatch(/never ask for something already confirmed/i);
  });

  it("follows them in its own examples", () => {
    expect(examples).toHaveLength(3);
    for (const { source, output } of examples) {
      for (const i of output.items.filter((x) => x.quote)) {
        expect(source).toContain(i.quote);
        expect(i.quote!.split(/\s+/).length, i.quote!).toBeGreaterThanOrEqual(2);
        expect(i.quote!.split(/\s+/).length, i.quote!).toBeLessThanOrEqual(8);
      }
      const refs = new Set(output.items.map((i) => i.ref));
      for (const q of output.questions) {
        expect(questionProblems(q.text)).toEqual([]);
        expect(q.resolves.every((r) => refs.has(r))).toBe(true);
      }
    }
    expect(Math.max(...examples.map((e) => e.output.items.filter((i) => i.category === "features" && i.label === "confirmed").length))).toBeGreaterThan(1);
  });

  it("does not use a request the eval measures", () => {
    for (const { source } of examples) for (const f of loadFixtures()) expect(f.text).not.toContain(source.slice(0, 40));
  });
});

it("reads what is ordered online between the two words", async () => {
  const { items } = await run(null, "Hi! We need a website for our bakery with online cake ordering.");
  expect(items.find((i) => i.category === "features")).toMatchObject({ label: "confirmed", text: "Online cake ordering", quote: "online cake ordering" });
  expect(items.some((i) => i.label === "missing" && i.checklistField === "features")).toBe(false);
});
