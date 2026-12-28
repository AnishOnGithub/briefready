import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { findField } from "@/lib/checklists";
import { plainTitle } from "@/lib/hinglish";
import { mergeChecklist } from "@/lib/merge";
import { buildQuestions, questionProblems } from "@/lib/questions";
import { PROJECT_TYPES } from "@/lib/schemas";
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

describe("page examples come from the kind of project", () => {
  const pageQuestion = (items: ReviewItem[], type: ProjectType) => ask(items, type).filter((q) => /\bpages\b.*\bexample\b/.test(q));
  /** Words that belong to one kind of business or product. */
  const SPECIFIC: Record<string, RegExp> = { food: /\bmenu\b/, shop: /\b(?:cart|checkout|catalogue|product page|shop)\b/, app: /\bscreens?\b/ };
  const BAKERY = feature("Website for a bakery", "website for our bakery", { category: "deliverables" });
  const CLOTHES = feature("Website for a clothing brand", "site for my clothing brand", { category: "deliverables" });

  it("a clothing brand is not asked about a menu", () => {
    expect(pageQuestion([CLOTHES], "website")).toEqual(["Which pages do you need, for example home, about, services, contact?"]);
  });
  it("a bakery is", () => {
    expect(pageQuestion([BAKERY], "website")).toEqual(["Which pages do you need, for example home, about, menu, contact?"]);
  });
  it("a store is asked about a shop’s pages", () => {
    expect(pageQuestion([CLOTHES], "online_store")).toEqual([]);
    expect(findField("online_store", "pages")!.question).toBe("Which pages do you need, for example home, shop or catalogue, product page, cart, checkout?");
  });
  it("no type borrows words from another", () => {
    for (const type of PROJECT_TYPES) {
      const own = type === "online_store" ? "shop" : "";
      for (const q of pageQuestion([CLOTHES], type)) for (const [kind, re] of Object.entries(SPECIFIC)) if (kind !== own) expect(q, type).not.toMatch(re);
    }
  });
});

describe("examples leave out what the client confirmed", () => {
  const PAY = feature("Payment gateway", "payment gateway chahiye");
  const tools = (items: ReviewItem[]) => ask(items).find((q) => /tools/.test(q));
  it("tools: payments", () => {
    expect(tools([PAY])).toBe("Apart from payments, does it need to connect to any tools you already use, like a booking system or CRM?");
    expect(tools([PAY, feature("Online booking")])).toBe("Does it need to connect to any other tools you already use, like a CRM or stock system?");
    expect(tools([feature("Photo gallery")])).toBe("Does it need to connect to any tools you already use, like payments or a booking system?");
  });
  it("an AI-written question", () => {
    const missing: ReviewItem = { id: "i", category: "technical", label: "missing", text: "Integrations", source: "model", checklistField: "integrations" };
    const model = (text: string) => ask([PAY, missing], "website", [{ id: "a", priority: 2, text, resolves: ["i"] }]);
    expect(model("Which tools must it work with, for example Razorpay, a CRM or Instagram?")).toContain("Which other tools must it work with, for example a CRM or Instagram?");
    expect(model("Do you need any integrations, such as payments?")).toContain("Do you need any other integrations?");
    expect(model("Which tools must it work with, for example a CRM or Instagram?")).toContain("Which tools must it work with, for example a CRM or Instagram?");
  });
  it("a point that is only Unclear stays an example", () => {
    expect(tools([{ ...PAY, label: "unclear" }])).toContain("like payments or a booking system");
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
