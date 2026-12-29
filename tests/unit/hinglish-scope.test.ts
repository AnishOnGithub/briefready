import { describe, expect, it } from "vitest";
import { extractAdditions } from "@/lib/additions";
import { analyze } from "@/lib/analyze";
import { detectChanges } from "@/lib/scope";

const NOW = () => Date.parse("2026-12-29T06:00:00Z");
const read = (text: string) => analyze({ text }, { provider: null, now: NOW });

describe("scope changes in Hinglish", () => {
  const REQUEST = "Website chahiye bakery ke liye. Online cake order aur blog chahiye. 5 pages. Budget ₹40,000. Deadline 15 March 2027.";
  const alerts = async (text: string) => detectChanges((await read(REQUEST)).items, { id: "m2", text }, new Date(NOW())).map((a) => [a.type, a.what, a.quote]);
  it.each([
    ["blog rehne do", [["removed", "feature", "blog rehne do"]]],
    ["budget ab 30 hazaar hi hai", [["changed", "budget", "30 hazaar"]]],
    ["30 hazaar mein ho jayega kya?", [["changed", "budget", "30 hazaar"]]],
    ["jaldi chahiye thoda", [["changed", "deadline", "jaldi chahiye"]]],
    ["logo bhi bana dena", [["added", "feature", "logo"]]],
    ["bhai logo bhi bana dena, aur delivery tracking bhi add kar do", [["added", "feature", "logo"], ["added", "feature", "delivery tracking"]]],
    ["hindi version bhi chahiye", [["added", "feature", "hindi version"]]],
    ["coupon code ka option bhi de do", [["added", "feature", "coupon code"]]],
    ["live chat ho sake to add kar dena", [["added", "feature", "live chat"]]],
    ["Customers should be able to track their order", [["added", "feature", "track their order"]]],
    ["thik hai, badhiya kaam", []],
    ["invoice bhi de do", []],
  ])("%s", async (text, want) => expect(await alerts(text)).toEqual(want));
  it("“photos bhi bana do” is about the work", () => expect(extractAdditions("photos bhi bana do")).toEqual([]));
});
