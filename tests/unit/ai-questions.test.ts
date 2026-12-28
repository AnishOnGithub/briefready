import { describe, expect, it } from "vitest";
import { decodeEntities } from "@/lib/ai/call";
import { withoutKnownExamples } from "@/lib/examples";
import { buildQuestions } from "@/lib/questions";
import { runRules } from "@/lib/rules";
import { withFullerQuotes } from "@/lib/safety-net";
import type { ClientQuestion, ReviewItem } from "@/lib/types";

/** Faults seen in 54 live AI reviews on 29 December 2026. */
const point = (over: Partial<ReviewItem>): ReviewItem => ({ id: "a", category: "budget", label: "unclear", text: "Budget", source: "model", quoteVerified: true, ...over });
const asked = (text: string, ...resolves: string[]): ClientQuestion => ({ id: "m1", priority: 1, text, resolves });
const texts = (items: ReviewItem[], qs: ClientQuestion[]) => buildQuestions(items, "website", qs).map((q) => q.text);

describe("questions the AI writes", () => {
  it("“would you like the CRM hosted” is not a list of examples", () => {
    const crm = point({ id: "c", category: "deliverables", label: "confirmed", text: "A CRM application", quote: "a CRM" });
    for (const q of ["Where would you like the CRM to be hosted?", "How would customers like the CRM to look?", "Which CRM do you like?"]) expect(withoutKnownExamples(q, [crm])).toBe(q);
    expect(withoutKnownExamples("Which tools should it connect to, like a CRM or a stock system?", [crm])).toBe("Which other tools should it connect to, like a stock system?");
  });

  it("never names a price of ours, or a placeholder", () => {
    const b = point({ quote: "Not sure about the budget yet" });
    for (const q of ["Our estimate is around £2,000. Does that fit?", "Based on this, our estimate is around X. Does that fit your expectations?", "Is [amount] fine for you?"]) {
      expect(texts([b], [asked(q, "a")])).not.toContain(q);
      expect(texts([b], [asked(q, "a")]).length).toBeGreaterThan(0);
    }
    expect(texts([b], [asked("What budget did you set aside for the X account?", "a")])).toContain("What budget did you set aside for the X account?");
  });

  it("a sentence is not named as a feature", () => {
    const f = (id: string, text: string) => point({ id, category: "features", checklistField: "features", label: "confirmed", text, quote: text });
    expect(texts([f("a", "Shipping is UK only"), f("b", "Size guide"), point({ id: "p", label: "missing", category: "deliverables", checklistField: "pages", text: "Pages" })], [])).toContain("Besides the features you listed, what else should the site do?");
  });

  it("a verb cut from its object is not named as a feature", () => {
    const f = (id: string, text: string) => point({ id, category: "features", checklistField: "features", label: "confirmed", text, quote: text });
    expect(texts([f("a", "See before and after pics"), f("b", "Leave reviews"), point({ id: "p", label: "missing", category: "deliverables", checklistField: "pages", text: "Pages" })], [])).toContain("Besides the features you listed, what else should the site do?");
  });

  it("does not ask the client whether they require an advance", () => {
    const pay = point({ id: "p", label: "missing", text: "Payment", checklistField: "payment_terms" });
    expect(texts([pay], [asked("Do you require any advance payment, and what is your preferred payment schedule?", "p")])).toEqual(["Are you happy to pay part in advance, and the rest in stages or on completion?"]);
  });

  it("two amounts are one question", () => {
    const items = [point({ quote: "up to £7,500" }), point({ id: "b", quote: "£3,000", source: "rules" }), point({ id: "p", label: "missing", text: "Payment", checklistField: "payment_terms", quote: undefined })].map((i) => ({ ...i, checklistField: i.checklistField ?? "budget" }));
    const out = texts(items, [asked("What is the final approved budget, £7,500 or £3,000?", "a")]);
    expect(out.filter((q) => /£/.test(q))).toEqual(["What is the final approved budget, £7,500 or £3,000?"]);
    expect(out.some((q) => /in advance/.test(q))).toBe(true);
  });

  it("never quotes words back that the client did not write", () => {
    const made = point({ category: "deliverables", quote: "website for a dog groomers", quoteVerified: false });
    expect(texts([made], [])).toEqual([]);
    expect(texts([{ ...made, category: "budget", quote: "around £900 maybe", checklistField: "budget" }], [])).toEqual(["Do you have a budget range in mind for this project?"]);
  });
});

describe("the client's fuller words", () => {
  const read = (text: string, field: string, ...quotes: string[]) => {
    const model = quotes.map((quote, n) => point({ id: `m${n}`, category: "technical", label: "confirmed", text: quote, quote, checklistField: field, span: { start: text.indexOf(quote), end: text.indexOf(quote) + quote.length } }));
    return withFullerQuotes(text, runRules(text), field === "assets" ? "design_branding" : "online_store", model);
  };
  it("“card through Stripe” keeps “pay by” from the request", () => {
    const text = "We want an online shop for candles. Customers pay by card through Stripe.";
    const [p] = read(text, "payment_methods", "card through Stripe");
    expect(p.quote).toBe("pay by card through Stripe");
    expect(text.slice(p.span!.start, p.span!.end)).toBe(p.quote);
  });
  it("items of a list keep their own words", () => {
    expect(read("We need a logo, a colour palette and packaging design.", "assets", "a colour palette", "packaging design").map((p) => p.quote)).toEqual(["a colour palette", "packaging design"]);
  });
});

it("reads “&#163;7,500” as £7,500, unless the client wrote it that way", () => {
  expect(decodeEntities({ a: ["up to &#163;7,500", "R&amp;D &#xA3;5 &lt;b&gt;"], n: 1, z: null }, "up to £7,500")).toEqual({ a: ["up to £7,500", "R&D £5 <b>"], n: 1, z: null });
  expect(decodeEntities("a &amp; b", "<p>a &amp; b</p>")).toBe("a &amp; b");
});
