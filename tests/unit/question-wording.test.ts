import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { plainTitle } from "@/lib/hinglish";
import { mergeChecklist } from "@/lib/merge";
import { buildQuestions, questionProblems } from "@/lib/questions";
import type { ClientQuestion, ProjectType, ReviewItem } from "@/lib/types";
import { loadFixtures } from "@/scripts/fixtures";

const NOW = () => Date.parse("2026-12-28T12:00:00Z");
const feature = (text: string, quote = text, more: Partial<ReviewItem> = {}): ReviewItem => ({ id: `f-${text}`, category: "features", label: "confirmed", text, quote, source: "model", ...more });
const ask = (items: ReviewItem[], type: ProjectType = "website", model: ClientQuestion[] = []) => buildQuestions(mergeChecklist(items, type), type, model).map((q) => q.text);
const outsideQuotes = (q: string) => q.replace(/“[^”]*”/g, " ").toLowerCase();

describe("questions name points by their title, never by a raw quote", () => {
  it("Hinglish quotes", () => {
    const qs = ask([feature("Payment gateway", "payment gateway chahiye"), feature("Admin panel", "admin panel bhi")]);
    expect(qs).toContain("Besides the payment gateway and the admin panel, what else should the site do?");
  });

  it("titles that are themselves in Hinglish are cleaned", () => {
    const qs = ask([feature("Online order ho jaye"), feature("UPI payment bhi chahiye")]);
    expect(qs).toContain("Besides the online order and the UPI payment, what else should the site do?");
  });

  it("English titles that differ from the quote", () => {
    const qs = ask([feature("Members can book classes", "book a slot in our classes whenever they like"), feature("Instagram feed", "show off our insta on the front")]);
    expect(qs).toContain("Besides booking classes and the Instagram feed, what else should the site do?");
  });

  it("a title that does not read well in a sentence is not used", () => {
    const qs = ask([feature("Payments: UPI, cards and cash on delivery"), feature("fees ka hisaab rakhna")]);
    expect(qs).toContain("Besides the features you listed, what else should the site do?");
  });

  it("drops an AI question with loose Hinglish, and still asks about the point", () => {
    const items = mergeChecklist([{ id: "d", category: "timeline", label: "unclear", text: "Before Diwali", quote: "diwali se pehle", source: "model", checklistField: "deadline" }], "website");
    const qs = buildQuestions(items, "website", [{ id: "a", priority: 1, text: "Which date is diwali se pehle for you?", resolves: ["d"] }]);
    expect(qs.map((q) => q.text)).not.toContain("Which date is diwali se pehle for you?");
    expect(qs.some((q) => q.resolves.includes("d"))).toBe(true);
  });

  it("on every request in the test data", async () => {
    for (const f of loadFixtures()) {
      const r = await analyze({ text: f.text }, { provider: null, now: NOW });
      for (const q of r.questions) {
        expect(questionProblems(q.text), q.text).toEqual([]);
        expect(plainTitle(outsideQuotes(q.text)), `${f.id}: ${q.text}`).toBe(outsideQuotes(q.text));
        for (const i of r.items) if (i.quote && i.quote.split(" ").length > 2 && !i.text.toLowerCase().includes(i.quote.toLowerCase())) expect(outsideQuotes(q.text), f.id).not.toContain(i.quote.toLowerCase());
      }
    }
  });
});

describe("plainTitle", () => {
  it.each([
    ["payment gateway chahiye", "payment gateway"],
    ["Online order ho jaye", "Online order"],
    ["attendance dekh sake", "attendance"],
    ["UPI payment bhi add kar do", "UPI payment"],
    ["ek blog", "blog"],
    ["Add to cart", "Add to cart"],
    ["things to do", "things to do"],
    ["chahiye", "chahiye"],
  ])("%s → %s", (from, to) => expect(plainTitle(from)).toBe(to));
});
