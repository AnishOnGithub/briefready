import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { getChecklist } from "@/lib/checklists";
import { findEvidence } from "@/lib/evidence";
import { mergeChecklist } from "@/lib/merge";
import { detectProjectType } from "@/lib/project-type";
import { buildQuestions, MAX_QUESTIONS, priorityOf, questionProblems } from "@/lib/questions";
import { loadFixtures } from "@/scripts/fixtures";
import { fakeProvider } from "../helpers/ai";

const REPRO = loadFixtures().find((f) => f.id === "48-hinglish-clothing")!.text;
const NOW = () => Date.parse("2026-12-28T12:00:00Z");

describe("online store detection", () => {
  it.each([
    "I need an ecommerce website",
    "E-commerce site for shoes",
    "We want an online store for our pottery",
    "online shop chahiye",
    "I want to sell my candles online",
    "ecommerce site banana hai",
    "apna saman online bechna hai",
    "A Shopify store for our tea brand",
    "Can you build a WooCommerce shop?",
    "Website with a product catalogue, cart and checkout",
    "D2C brand, need a site with checkout",
    REPRO,
  ])("store: %s", (t) => expect(detectProjectType(t).type).toBe("online_store"));

  it.each([
    ["Website for my barber shop, with opening hours", "website"],
    ["A new website for our book store. We already have an online store on Shopify.", "website"],
    ["Need a 5 page website that shows our products", "website"],
    ["A mobile app for our coffee shop, iOS and Android", "mobile_app"],
    ["Logo and packaging for my online store", "design_branding"],
  ])("not a store: %s", (t, type) => expect(detectProjectType(t).type).toBe(type));
});

describe("the reported request", () => {
  const check = (r: Awaited<ReturnType<typeof analyze>>) => {
    expect(r.projectType).toBe("online_store");
    const label = (re: RegExp) => r.items.find((i) => re.test(i.text))?.label;
    expect(label(/^Payment gateway/)).toBe("confirmed");
    expect(label(/^Admin panel/)).toBe("confirmed");
    for (const key of ["products", "platform", "payment_methods"]) {
      const i = r.items.find((x) => x.checklistField === key)!;
      expect([key, i.label, priorityOf(i, "online_store")]).toEqual([key, "missing", 1]);
    }
    for (const gone of ["seo", "cms", "hosting_domain"]) expect(r.items.some((i) => i.checklistField === gone)).toBe(false);
  };
  it("quick check", async () => check(await analyze({ text: REPRO }, { provider: null, now: NOW })));
  it("AI review, also when the AI takes “payment gateway” for the provider", async () => {
    const item = (ref: string, category: string, text: string, quote: string, checklistField: string | null) => ({ ref, category, label: "confirmed", text, quote, reason: null, checklistField, from: "request" });
    const provider = fakeProvider({
      projectType: "online_store",
      items: [
        item("a", "deliverables", "Online store for a clothing brand", "ecommerce site banana hai mere clothing brand ke liye", "products"),
        item("b", "technical", "Payment gateway", "payment gateway chahiye", "payment_methods"),
        item("c", "features", "Admin panel", "admin panel bhi", null),
      ],
      questions: [],
    });
    check(await analyze({ text: REPRO }, { provider, now: NOW }));
  });
});

describe("how a store request is read", () => {
  const read = async (text: string) => {
    const r = await analyze({ text }, { provider: null, now: NOW });
    return (key: string) => r.items.filter((i) => i.checklistField === key).map((i) => [i.label, i.quote ?? null]);
  };
  it("delivery charges and free-delivery limits are not the budget", async () => {
    const get = await read("Online store for tea. Shipping is UK only, £3.95 flat rate, free over £40. Budget £2,500.");
    expect(get("budget")).toEqual([["confirmed", "£2,500"]]);
    expect(get("shipping")[0]).toEqual(["confirmed", "Shipping is UK only, £3.95 flat rate, free over £40"]);
  });
  it("return windows and repeat orders are not the deadline", async () => {
    const get = await read("Online store for coffee. Returns within 30 days. Customers get a bag every 4 weeks.");
    expect(get("deadline")).toEqual([["missing", null]]);
  });
  it("a working time still is", async () => {
    const get = await read("Online store for coffee, needed within 4 weeks.");
    expect(get("deadline")[0][0]).not.toBe("missing");
  });
  it("naming a provider answers how customers pay, once", async () => {
    const r = await analyze({ text: "Online shop for candles. Customers pay by card through Stripe." }, { provider: null, now: NOW });
    expect(r.items.filter((i) => /stripe/i.test(i.quote ?? "")).map((i) => [i.checklistField, i.quote])).toEqual([["payment_methods", "pay by card through Stripe"]]);
  });
  it("online or cash leaves the provider open", async () => {
    const get = await read("Online shop chahiye, payment online ya cash dono chalega.");
    expect(get("payment_methods")).toEqual([["unclear", "cash"]]);
  });
  it("“instagram jaisa look” is about the look, “clothing brand” is not", async () => {
    expect((await read("Ecommerce site for my clothing brand, instagram jaisa look"))("brand_refs")).toEqual([["unclear", "instagram jaisa look"]]);
    expect((await read("Ecommerce site for my clothing brand"))("brand_refs")).toEqual([["missing", null]]);
  });
  it("no quote stops in the middle of a word", () => {
    for (const f of loadFixtures().filter((x) => x.projectType === "online_store" && !x.me)) {
      for (const key of getChecklist("online_store").map((c) => c.key))
        for (const e of findEvidence(f.text, key)) expect(/^[\p{L}\p{N}]/u.test(f.text.slice(e.span.end)) && /[\p{L}\p{N}]$/u.test(e.quote), `${f.id}: ${e.quote}`).toBe(false);
    }
  });
});

describe("online store checklist", () => {
  it("has the topics that decide the price, and none of the generic website ones", () => {
    const fields = getChecklist("online_store");
    expect(fields.filter((f) => f.priority === 1).map((f) => f.key)).toEqual(["products", "platform", "payment_methods", "deadline", "budget", "payment_terms"]);
    for (const key of ["shipping", "returns", "taxes", "stock_orders", "customer_accounts", "product_content", "acceptance", "maintenance"]) expect(fields.map((f) => f.key)).toContain(key);
    for (const f of fields) expect(questionProblems(f.question), f.key).toEqual([]);
  });
  it("with nothing said, every blocking topic is asked about in at most eight questions", () => {
    const items = mergeChecklist([], "online_store");
    const qs = buildQuestions(items, "online_store");
    expect(qs.length).toBeLessThanOrEqual(MAX_QUESTIONS);
    const asked = new Set(qs.flatMap((q) => q.resolves));
    expect(items.filter((i) => priorityOf(i, "online_store") <= 2 && !asked.has(i.id))).toEqual([]);
  });
});
