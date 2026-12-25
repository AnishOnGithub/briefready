import { describe, expect, it } from "vitest";
import { extractMoney, isFirmAmount } from "@/lib/money";

const one = (t: string) => {
  const hits = extractMoney(t);
  expect(hits, t).toHaveLength(1);
  expect(t.slice(hits[0].span.start, hits[0].span.end)).toBe(hits[0].raw);
  return hits[0];
};

describe("extractMoney", () => {
  it.each([
    ["Our budget is £15,000.", "GBP", 15000, 15000, "£15,000"],
    ["Budget is Rs. 40,000", "INR", 40000, 40000, "Rs. 40,000"],
    ["Budget: ₹2 lakh", "INR", 200000, 200000, "₹2 lakh"],
    ["Budget: 2–3 lakh", null, 200000, 300000, "2–3 lakh"],
    ["Budget is 50k", null, 50000, 50000, "50k"],
    ["We can spend 1.5 crore", null, 15000000, 15000000, "1.5 crore"],
    ["₹50,000 to ₹80,000", "INR", 50000, 80000, "₹50,000 to ₹80,000"],
    ["between $5k-$8k", "USD", 5000, 8000, "between $5k-$8k"],
    ["budget between 40k and 60k", null, 40000, 60000, "between 40k and 60k"],
    ["Budget is €5-8k", "EUR", 5000, 8000, "€5-8k"],
    ["Budget 1,50,000 INR", "INR", 150000, 150000, "1,50,000 INR"],
  ])("%s is firm", (text, currency, min, max, raw) => {
    const h = one(text);
    expect(h).toMatchObject({ currency, min, max, raw, approx: false });
    expect(isFirmAmount(h)).toBe(true);
  });

  it.each(["around £15,000", "Budget around 3 lakh", "Budget is 3 lakh approx", "roughly 50k budget", "Budget £3k, flexible"])("%s is approximate", (text) => {
    expect(one(text).approx).toBe(true);
  });

  it("reads ceilings and minimums", () => {
    const max = one("Budget is under 1L");
    expect(max).toMatchObject({ max: 100000, approx: false });
    expect(max.min).toBeUndefined();
    expect(isFirmAmount(max)).toBe(true);
    expect(isFirmAmount(one("Up to £3,000"))).toBe(true);
    expect(isFirmAmount(one("at least £3,000"))).toBe(false);
  });

  it.each([
    "around 1,200 words each",
    "We have 3 lakh users",
    "a charity 5k run in June",
    "roughly 30 products",
    "Call 07700 900123",
    "founded in 2015",
    "We sell candles for £25",
    "8 blog posts per month",
    "the room is 5 m wide",
    "a 4-page website",
  ])("%s is not a budget", (text) => {
    expect(extractMoney(text)).toEqual([]);
  });

  it("does not swallow a count that follows an amount", () => {
    expect(one("Budget is £3,000 and 5 pages").raw).toBe("£3,000");
  });
});
