import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { findField } from "@/lib/checklists";
import { extractDates } from "@/lib/dates";
import { plainTitle } from "@/lib/hinglish";
import { mergeChecklist } from "@/lib/merge";
import { extractMoney } from "@/lib/money";
import { buildQuestions, questionProblems } from "@/lib/questions";
import { PROJECT_TYPES } from "@/lib/schemas";
import type { ClientQuestion, ProjectType, ReviewItem } from "@/lib/types";
import { loadFixtures } from "@/scripts/fixtures";
import { SERVED_DIR, type Served } from "@/scripts/record-served";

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

describe("two topics in one question", () => {
  const dir = path.join(SERVED_DIR, "gemini-3.5-flash-lite");
  const saved = readdirSync(dir).map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")) as Served);

  /** `without`: topics settled in the meantime, which changes what the others are paired with. */
  const questionsFor = (id: string, ...without: string[]) => {
    const f = JSON.parse(readFileSync(path.join(dir, `${id}.json`), "utf8")) as Served;
    return buildQuestions(f.result.items.filter((i) => !without.includes(i.checklistField ?? "")), f.result.projectType).map((q) => q.text);
  };

  it("asks about the date, amount or number the client gave, not for them", () => {
    expect(questionsFor("48-hinglish-clothing")).toContain("Is your budget ₹50,000–60,000 or in another currency, and can you pay part of it in advance?");
    expect(questionsFor("07-shop-mixed", "payment_terms")).toContain("What exact date do you mean by “before Christmas”, and what budget range do you have in mind?");
    expect(questionsFor("31-best-price")).toContain("How many exactly is “around 200 products”, and should the store run on Shopify, WooCommerce or something custom?");
  });

  it("only shares a question between related topics, and still asks about everything that blocks a quote", () => {
    const missing = (type: ProjectType) => buildQuestions(mergeChecklist([], type), type);
    const store = missing("online_store").map((q) => q.text);
    expect(store).toHaveLength(8);
    expect(store).toContain("How will customers pay: UPI, cards or cash on delivery, and can they check out without an account?");
    expect(store).toContain("Where will you deliver and what will it cost, and can customers return or exchange items?");
    expect(store).toContain("How will you decide the work is finished and ready to sign off?");

    // Sign-off goes with the goal or the review of drafts, never with accounts, logos or tools.
    const topicsOf = new Map(PROJECT_TYPES.flatMap((type) => mergeChecklist([], type).map((i) => [i.id, i.checklistField] as const)));
    for (const type of PROJECT_TYPES)
      for (const q of missing(type)) {
        const topics = q.resolves.map((id) => topicsOf.get(id));
        if (topics.includes("acceptance") && topics.length > 1) expect(topics.filter((t) => t !== "acceptance")).toEqual([expect.stringMatching(/^(?:purpose|review_publish)$/)]);
        if (topics.includes("maintenance") && topics.length > 1) expect(topics).toContain("revisions");
      }
  });

  it("never asks for a date or amount again in any saved AI review", () => {
    for (const f of saved) {
      const { items, projectType } = f.result;
      for (const q of buildQuestions(items, projectType)) {
        const unclear = items.filter((i) => q.resolves.includes(i.id) && i.label === "unclear" && i.quote);
        if (unclear.some((i) => i.checklistField === "deadline" && extractDates(i.quote!).length > 0)) expect(q.text, f.text).not.toMatch(/^When do you need this finished/);
        if (unclear.some((i) => i.checklistField === "budget" && extractMoney(`Budget ${i.quote}`).length > 0)) expect(q.text, f.text).not.toMatch(/budget range do you have in mind/);
      }
    }
  });
});
