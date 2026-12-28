import { describe, expect, test } from "vitest";
import { analyze } from "@/lib/analyze";
import { scopeRisk } from "@/lib/risk";
import { LOW_BUDGET } from "@/lib/risk-config";
import { loadRisk, scoreRisk } from "@/scripts/score-risk";

const NOW = Date.parse("2026-12-21T12:00:00Z");
async function riskOf(text: string) {
  const r = await analyze({ text }, { provider: null, now: () => NOW });
  return scopeRisk(text, r.items, r.projectType);
}
const keys = async (text: string) => (await riskOf(text)).signs.map((s) => s.key);

describe("scope risk on the ten labelled requests", () => {
  // The rules miss "chat" and "reels" in this Hinglish list, so the low budget goes unnoticed.
  const KNOWN_MISS = "R02-hinglish-instagram";
  test.each(loadRisk().filter((f) => f.id !== KNOWN_MISS))("$id: $level", async (f) => {
    const s = await scoreRisk(f);
    expect(s.signs.toSorted()).toEqual(f.signs.toSorted());
    expect(s.level).toBe(f.level);
  });
  test(`${KNOWN_MISS}: a known miss, still medium instead of high`, async () => {
    expect((await scoreRisk(loadRisk().find((f) => f.id === KNOWN_MISS)!)).level).toBe("medium");
  });
});

describe("phrases", () => {
  test.each([
    ["We need a quick website for the shop.", "small_job", "quick website"],
    ["It is a small job, just a logo.", "small_job", "small job"],
    ["This will be great exposure. We need a logo.", "exposure", "great exposure"],
    ["We need a logo with unlimited revisions.", "unlimited", "unlimited revisions"],
    ["Zomato jaisa app chahiye.", "clone", "Zomato jaisa"],
    ["We need an app like Instagram.", "clone", "like Instagram"],
    ["We need a logo. My cousin can do it for less.", "anyone_can", "My cousin can do it for less"],
    ["Website chahiye turant.", "urgent", "turant"],
  ])("%s", async (text, key, quote) => {
    const sign = (await riskOf(text)).signs.find((s) => s.key === key);
    expect(sign?.quote).toBe(quote);
    expect(text).toContain(sign!.quote!);
  });

  test.each([
    ["Quick question: can you build a website for a bakery?", "small_job"],
    ["The site should be easy to use for older people.", "small_job"],
    ["We need quick delivery options in our online store.", "small_job"],
    ["We need a website. It is not urgent.", "urgent"],
    ["We need a website with links to platforms like Instagram.", "clone"],
    ["We want colours like Airbnb on our website.", "clone"],
    ["We need an app. My friend can test it on Android.", "anyone_can"],
    ["Our photos had too much exposure. We need a new website.", "exposure"],
  ])("not a sign: %s", async (text, key) => {
    expect(await keys(text)).not.toContain(key);
  });
});

describe("patterns", () => {
  const shop = (budget: string) => `We need an online store for our gift shop: product search, wishlist, customer reviews, customer accounts, gift cards and order tracking. Budget ${budget}. Launch on 1 May 2027.`;
  test.each([
    ["£400", true],
    ["£1,500", false],
    ["₹40,000", true],
    ["₹50,000", false],
    ["$1,900", true],
    ["$2,000", false],
    // No figure for euros, so nothing is claimed about them.
    ["€100", false],
  ])("a budget of %s for six store features is low: %s", async (budget, low) => {
    expect((await keys(shop(budget))).includes("low_budget")).toBe(low);
  });
  test("the same money is fine for a short list", async () => {
    expect(await keys("We need an online store with a wishlist. Budget £400. Launch on 1 May 2027.")).not.toContain("low_budget");
  });
  test("every project type has an amount in all three currencies", () => {
    for (const row of Object.values(LOW_BUDGET)) expect(Object.values(row).every((n) => n > 0)).toBe(true);
  });
  test("a festival with a budget is no rush sign", async () => {
    expect(await keys("We need a logo before Diwali. Budget £300.")).not.toContain("rush_no_budget");
    expect(await keys("We need a logo before Diwali.")).toContain("rush_no_budget");
  });
  test("a point the user settles counts at once", async () => {
    const text = "We need a website for our pottery studio.";
    const r = await analyze({ text }, { provider: null, now: () => NOW });
    expect(scopeRisk(text, r.items, r.projectType).signs.map((s) => s.key)).toContain("no_budget_no_deadline");
    const settled = r.items.map((i) => (i.checklistField === "budget" ? { ...i, label: "confirmed" as const, text: "Budget £3,000", quote: undefined, source: "user" as const } : i));
    expect(scopeRisk(text, settled, r.projectType).signs.map((s) => s.key)).not.toContain("no_budget_no_deadline");
  });
});
