import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { getChecklist } from "@/lib/checklists";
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

describe("online store checklist", () => {
  it("has the topics that decide the price, and none of the generic website ones", () => {
    const fields = getChecklist("online_store");
    expect(fields.filter((f) => f.priority === 1).map((f) => f.key)).toEqual(["products", "platform", "payment_methods", "deadline", "budget"]);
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
