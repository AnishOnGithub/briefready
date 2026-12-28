import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import type { Provider } from "@/lib/ai/types";
import { AnswerCache } from "@/lib/ai/cache";
import { currencyNamed, withCurrencyCheck } from "@/lib/currency";
import { openPoint, openText } from "@/lib/open-point";
import { questionForItem, questionProblems } from "@/lib/questions";
import type { ModelOutput, ReviewItem } from "@/lib/types";

const NOW = Date.parse("2026-12-29T06:00:00Z");
const review = (text: string, reply?: string) => analyze({ text, reply }, { provider: null, now: () => NOW });
const budgetOf = async (text: string, reply?: string) => {
  const r = await review(text, reply);
  const item = r.items.find((i) => i.checklistField === "budget")!;
  return { item, label: item.label, reason: item.reason, question: r.questions.find((q) => q.resolves.includes(item.id))?.text, brief: item.label === "unclear" ? openText(openPoint(item)) : undefined };
};

describe("a budget without a currency", () => {
  it("50-60k tak, in Hinglish: Unclear, rupees suggested and still asked", async () => {
    const b = await budgetOf("Logo chahiye mere cafe ke liye. budget 50-60k tak.");
    expect(b).toMatchObject({ label: "unclear", reason: "Currency not stated (probably ₹)", brief: "50–60k · to confirm: the currency" });
    expect(b.question).toBe("For the budget, is that ₹50,000–60,000, or another currency?");
  });

  it("3 lakh: rupees are suggested among Hindi words, not in plain English", async () => {
    const hinglish = await budgetOf("Logo chahiye mere cafe ke liye. Budget 3 lakh hai.");
    expect(hinglish).toMatchObject({ label: "unclear", reason: "Currency not stated (probably ₹)" });
    expect(hinglish.question).toBe("For the budget, is that ₹3 lakh, or another currency?");
    const english = await budgetOf("We need a logo for our cafe. Budget is 3 lakh.");
    expect(english).toMatchObject({ label: "unclear", reason: "Currency not stated" });
    expect(english.question).toBe("Which currency is your budget of 3 lakh in?");
  });

  it("budget 60000: no currency is suggested", async () => {
    const b = await budgetOf("We need a logo for our cafe. budget 60000");
    expect(b).toMatchObject({ label: "unclear", reason: "Currency not stated" });
    expect(b.question).toBe("Which currency is your budget of 60000 in?");
  });

  it.each(["£1,800", "$2k", "Rs. 40,000", "₹3 lakh"])("%s is Confirmed", async (amount) => {
    expect(await budgetOf(`We need a logo for our cafe. Budget is ${amount}.`)).toMatchObject({ label: "confirmed" });
  });

  it("an approximate one says both", async () => {
    const b = await budgetOf("Website chahiye. Budget 50k ke around hai.");
    expect(b.reason).toBe("Approximate figure: confirm the ceiling. Currency not stated (probably ₹)");
    expect(b.brief).toBe("around 50k · to confirm: currency and whether this is the ceiling");
  });

  it("a currency named anywhere settles it", async () => {
    expect(await budgetOf("We need a logo, prices in GBP please. Budget is 2k.")).toMatchObject({ label: "confirmed" });
    expect(await budgetOf("We need a logo for our cafe. Budget is 50k.", "In rupees, yes.")).toMatchObject({ label: "confirmed" });
    const thread = await analyze({ text: "", messages: [{ id: "m1", author: "client", text: "Logo for our cafe please" }, { id: "m2", author: "me", text: "What is your budget in rupees?" }, { id: "m3", author: "client", text: "Budget is 50k" }] }, { provider: null, now: () => NOW });
    expect(thread.items.find((i) => i.checklistField === "budget")?.label).toBe("confirmed");
  });

  it("every question about it can be sent, also when paired", async () => {
    for (const text of ["Need a website. Budget 50k.", "Website chahiye, budget 50k.", "Website chahiye, budget 50k ke around.", "Need a website before Diwali, budget 60000", "ecommerce site chahiye diwali se pehle, budget 2-3 lakh"]) {
      const r = await review(text);
      const id = r.items.find((i) => i.checklistField === "budget")!.id;
      const q = r.questions.find((x) => x.resolves.includes(id))!.text;
      expect(questionProblems(q)).toEqual([]);
      expect(q).toContain("currency");
    }
  });

  it("the AI's Confirmed is checked too, and its quote stays", async () => {
    const text = "Logo chahiye mere cafe ke liye. budget 50-60k tak.";
    const output = { projectType: "design_branding", summary: "A logo", items: [{ ref: "i1", category: "budget", label: "confirmed", text: "Budget 50-60k", quote: "budget 50-60k tak", reason: null, checklistField: "budget", from: "request" }], questions: [] } as unknown as ModelOutput;
    const provider: Provider = { name: "gemini", model: "test", generate: async () => ({ json: output }) };
    const r = await analyze({ text }, { provider, now: () => NOW, cache: new AnswerCache(), log: () => {} });
    expect(r.meta.mode).toBe("full");
    const b = r.items.find((i) => i.checklistField === "budget")!;
    expect(b).toMatchObject({ source: "model", label: "unclear", reason: "Currency not stated (probably ₹)", quote: "budget 50-60k tak" });
    expect(b.check).toBeUndefined();
    expect(r.questions.map((q) => q.text)).toContain("For the budget, is that ₹50,000–60,000, or another currency?");
  });

  it.each([
    ["Currency is not specified", "Currency not stated (probably ₹)"],
    ["Currency not stated", "Currency not stated (probably ₹)"],
    ["Range given. No currency (INR or USD) is mentioned.", "Range given. Currency not stated (probably ₹)"],
  ])("the AI saying “%s” itself gets our wording, and so our question", (reason, ours) => {
    const point = { id: "b", category: "budget", checklistField: "budget", label: "unclear", text: "Budget 50-60k", quote: "budget 50-60k tak", reason, source: "model" } as ReviewItem;
    const once = withCurrencyCheck([point], "ek site chahiye, budget 50-60k tak");
    expect(once[0].reason).toBe(ours);
    expect(withCurrencyCheck(once, "ek site chahiye, budget 50-60k tak")).toEqual(once);
    expect(questionForItem(once[0], "website")).toContain("another currency");
  });

  it.each([["₹50 and £20", null], ["Rs 500", "INR"], ["we ship orders", null], ["US$ 40", "USD"], ["A$400", "AUD"]] as const)("the currency of %j is %s", (text, c) => expect(currencyNamed(text)).toBe(c));
});

describe("a question about our price is not a budget", () => {
  const withAi = async (text: string, quote: string, label = "confirmed") => {
    const output = { projectType: "website", summary: "A site", items: [{ ref: "i1", category: "budget", label, text: "Client is asking for the cost", quote, reason: null, checklistField: "budget", from: "request" }], questions: [] } as unknown as ModelOutput;
    const provider: Provider = { name: "gemini", model: "test", generate: async () => ({ json: output }) };
    const r = await analyze({ text }, { provider, now: () => NOW, cache: new AnswerCache(), log: () => {} });
    expect(r.meta.mode).toBe("full");
    return { budgets: r.items.filter((i) => i.checklistField === "budget"), questions: r.questions.map((q) => q.text).join("\n") };
  };

  it.each([
    ["We need a website for our bakery. Can you let me know how much this would cost?", "how much this would cost"],
    ["We need a website for our bakery. What would you charge?", "What would you charge"],
    ["Hello, what is your best price for a website for our saree shop?", "best price"],
    ["Bakery ke liye website chahiye, kitna kharcha aayega?", "kitna kharcha aayega"],
  ])("%s", async (text, quote) => {
    for (const label of ["confirmed", "unclear"]) {
      const r = await withAi(text, quote, label);
      expect(r.budgets.map((i) => i.label)).toEqual(["missing"]);
      expect(r.questions).toMatch(/budget/i);
    }
  });

  it("a budget without any amount is Unclear, and one in words or figures is left alone", async () => {
    const vague = await withAi("We need a website for our bakery. Our budget is flexible.", "Our budget is flexible");
    expect(vague.budgets).toMatchObject([{ label: "unclear" }]);
    const real = await withAi("We need a website for our bakery. How much would it cost? We have £2,000.", "We have £2,000");
    expect(real.budgets[0]).toMatchObject({ label: "confirmed", quote: "We have £2,000" });
    const words = await withAi("We need a website for our bakery. We can pay two thousand pounds.", "We can pay two thousand pounds");
    expect(words.budgets[0].quote).toBe("We can pay two thousand pounds");
  });
});

it("client words quoted in a question never end on “but”", () => {
  const point = { id: "b", category: "budget", checklistField: "budget", label: "unclear", text: "Running budget", quote: "150 pounds a month for running it but nothing fixed for the build yet", reason: "Build budget has no amount", source: "model" } as ReviewItem;
  expect(questionForItem(point, "mobile_app")).toBe("Is “150 pounds a month for running it” your ceiling, or is there room to move?");
});
