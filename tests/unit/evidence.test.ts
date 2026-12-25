import { describe, expect, it } from "vitest";
import { extractDates } from "@/lib/dates";
import { bestEvidence, findEvidence, rolesEvidence } from "@/lib/evidence";
import { extractFeatures } from "@/lib/features";
import { extractMoney } from "@/lib/money";
import { rulesOnlyItems, runRules } from "@/lib/rules";

const REF = new Date("2026-12-21T12:00:00Z");
const quotes = (text: string) => extractFeatures(text).map((f) => f.quote);

describe("answers to checklist topics", () => {
  it.each([
    ["content_owner", "We will send all texts and photos next week.", "We will send all texts and photos"],
    ["cms", "It has to run on Webflow.", "Webflow"],
    ["integrations", "It should connect to our Tally books.", "connect to our Tally"],
    ["style_refs", "I like the look of Aesop.", "like the look of Aesop"],
    ["rights", "We want full ownership of the files.", "full ownership of the files"],
    ["concepts_revisions", "Please send three concepts and two rounds of changes.", "three concepts and two rounds of changes"],
    ["accounts", "No login needed.", "No login needed"],
    ["quantity", "4 articles a month please", "4 articles a month"],
    ["data", "About 900 records must be migrated from Access.", "900 records must be migrated from Access"],
  ])("%s: %s", (key, text, quote) => {
    expect(bestEvidence(text, key)).toMatchObject({ quote, hedged: false });
  });

  it.each([
    ["style_refs", "I like the look of it"],
    ["cms", "We don't want WordPress"],
    ["brand_refs", "We don't have a logo yet"],
    ["content_owner", "Our photos are lovely"],
    ["integrations", "It should work with old phones"],
  ])("%s: a passing mention is not an answer: %s", (key, text) => {
    expect(findEvidence(text, key)).toEqual([]);
  });

  it("a hedge keeps an answer Unclear", () => {
    expect(bestEvidence("Maybe on Squarespace?", "cms")?.hedged).toBe(true);
    const text = "We need a website, maybe with Stripe?";
    expect(rulesOnlyItems(text, runRules(text, REF), "website").find((i) => i.checklistField === "integrations")).toMatchObject({ label: "unclear", quote: "Stripe" });
  });

  it("needs two kinds of people to say who uses it", () => {
    expect(rolesEvidence("Tutors list lessons and parents book them.")).toMatchObject({ quote: "Tutors list lessons and parents", hedged: false });
    expect(rolesEvidence("Staff book rooms.")?.hedged).toBe(true);
  });

  it("does not repeat the deliverable next to the list that names it", () => {
    const text = "We need a logo and business cards.";
    expect(rulesOnlyItems(text, runRules(text, REF), "design_branding").filter((i) => i.label === "confirmed").map((i) => i.quote)).toEqual(["a logo and business cards"]);
  });

  it("an amount in quoted history is not taken as the budget", () => {
    const text = "Website budget is £5,000.\n> We only have £3,000 for a website.";
    const budget = rulesOnlyItems(text, runRules(text, REF), "website").filter((i) => i.checklistField === "budget");
    expect(budget.map((i) => [i.quote, i.label])).toEqual([["£5,000", "confirmed"], ["£3,000", "unclear"]]);
  });
});

describe("features, wider patterns", () => {
  it("reads any job or role as the one doing it", () => {
    expect(quotes("Librarians reserve rooms, the driver uploads receipts and our team approves them.")).toEqual(["reserve rooms", "uploads receipts", "approves them"]);
  });
  it("takes the rest of a list that names a known part", () => {
    expect(quotes("A shop with a size guide, gift cards and a loyalty scheme.")).toEqual(["size guide", "gift cards", "loyalty scheme"]);
    expect(quotes("We come with our dog, a big smile and coffee.")).toEqual([]);
  });
  it("reads bullets that start with a verb, not other bullets", () => {
    expect(quotes("- save notes\n- share a trip\n- navy blue\n- 5 pages")).toEqual(["save notes", "share a trip"]);
  });
  it("reads Hinglish ability phrases, not launch talk", () => {
    expect(quotes("Dealer apna stock dekh sake. Website live ho jaye.")).toEqual(["stock dekh sake"]);
  });
});

describe("money and dates, new forms", () => {
  it.each([
    ["Budget is max. €2.500", { currency: "EUR", max: 2500, approx: false }],
    ["logo, 20k, urgent", { currency: null, min: 20000, max: 20000 }],
    ["We can do 30k a month", { currency: null, max: 30000, raw: "30k a month" }],
    ["We can go to 80k max", { max: 80000, raw: "80k max" }],
  ])("%s", (text, want) => expect(extractMoney(text)[0]).toMatchObject(want));

  it("does not take words or decimals for amounts", () => {
    expect(extractMoney("2.500 words")).toEqual([]);
    expect(extractMoney("5k run, 3k steps")).toEqual([]);
    expect(extractMoney("€1.5 per cup")[0].max).toBe(1.5);
  });

  it("a date the deadline is counted from is not the deadline", () => {
    const [anchor, before] = extractDates("We open on 3 May 2027 and must be live a week before that.", REF);
    expect(anchor).toMatchObject({ iso: "2027-05-03", anchor: true });
    expect(before).toMatchObject({ specific: false, iso: undefined });
  });
  it("seasons, terms and Easter are never firm dates", () => {
    for (const t of ["by summer", "sometime next term"]) expect(extractDates(t, REF)[0]).toMatchObject({ specific: false });
    expect(extractDates("by Easter", REF)[0]).toMatchObject({ iso: "2027-03-28", specific: false, holiday: "Easter" });
    expect(extractDates("3 lakh users a month", REF)).toEqual([]);
  });
});
