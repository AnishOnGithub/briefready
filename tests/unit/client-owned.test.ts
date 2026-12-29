import { describe, expect, it } from "vitest";
import { loadOwned, scoreOwned } from "@/scripts/score-owned";
import { AnswerCache } from "@/lib/ai/cache";
import { analyze } from "@/lib/analyze";
import { briefToText, buildBrief, buildChecklist } from "@/lib/brief";
import { findOwned } from "@/lib/client-owned";
import { buildExclusions } from "@/lib/exclusions";
import { buildQuestions } from "@/lib/questions";
import type { AnalysisResult, ModelOutput, ProjectType, ReviewItem } from "@/lib/types";

const NOW = () => Date.parse("2026-12-29T12:00:00Z");
const read = (text: string, more: { reply?: string } = {}) => analyze({ text, ...more }, { provider: null, now: NOW });
const topic = (r: { items: ReviewItem[] }, field: string) => r.items.filter((i) => i.checklistField === field).map((i) => [i.label, i.text, i.quote]);
const outOf = (r: AnalysisResult, text: string) => buildExclusions({ type: r.projectType, text, items: r.items });
const SITE = "Website for a clinic with online booking. Budget £2,000. ";

describe("the labelled requests", () => {
  it.each(loadOwned().map((f) => [f.id, f] as const))("%s", async (_, f) => {
    const { scores, ungrounded } = await scoreOwned(f);
    expect(ungrounded).toBe(0);
    for (const s of scores) expect(s, s.word).toMatchObject({ labelOk: true, outOk: true, ...(s.settled ? { asked: false } : {}) });
  });
});

describe("the client says who does it", () => {
  const find = (text: string, type: ProjectType = "website") => findOwned(text, type).map((o) => [o.topic, o.by, o.quote]);

  it.each<[string, string[], string]>([
    ["I'll take care of the SEO myself", ["seo"], "client"],
    ["Hosting and domain will be managed by our IT team", ["domain", "hosting"], "client"],
    ["The SEO we'll do ourselves", ["seo"], "client"],
    ["We'll host it ourselves", ["hosting"], "client"],
    ["We'll look after the site ourselves after launch", ["maintenance"], "client"],
    ["Leave the content to us", ["content"], "client"],
    ["We handle SEO in-house", ["seo"], "client"],
    ["We will handle the SEO, social media and hosting ourselves", ["hosting", "seo"], "client"],
    ["We will handle SEO ourselves, you handle hosting", ["seo"], "client"],
    ["SEO: not needed", ["seo"], "not_needed"],
    ["We do not require SEO or hosting", ["hosting", "seo"], "not_needed"],
    ["There's no need for SEO", ["seo"], "not_needed"],
    ["No SEO, no maintenance.", ["maintenance", "seo"], "not_needed"],
    ["SEO is out of scope", ["seo"], "not_needed"],
    ["hum hosting khud manage kar lenge", ["hosting"], "client"],
    ["SEO hamari team dekh legi", ["seo"], "client"],
    ["hosting humari taraf se hoga", ["hosting"], "client"],
    ["Photos hum khud khich lenge", ["photos"], "client"],
    ["SEO aur maintenance ki zarurat nahi hai", ["maintenance", "seo"], "not_needed"],
    ["bhai SEO rehne do", ["seo"], "not_needed"],
    ["SEO nahi karwana", ["seo"], "not_needed"],
  ])("%s", (text, topics, by) => {
    const got = find(text);
    expect(got.map(([t]) => t).sort()).toEqual(topics);
    expect(got.every(([, b]) => b === by)).toBe(true);
  });

  it.each([
    "SEO",
    "basic SEO setup",
    "We need SEO, hosting and maintenance",
    "SEO is important to us",
    "Should we handle SEO ourselves?",
    "Can we manage hosting ourselves or will you?",
    "Maybe we will handle SEO ourselves",
    "We will handle SEO ourselves if it is cheaper",
    "We can't handle SEO ourselves",
    "We don't want to handle hosting ourselves",
    "We will handle SEO ourselves but we need your help with it",
    "You will handle SEO",
    "Please take care of hosting and SEO",
    "We do SEO for restaurants and need a website",
    "We handle customer support ourselves",
    "Our customers will manage content on their profile",
    "So we can manage content ourselves",
    "We want to manage the content ourselves",
    "No content yet, no logo",
    "No hosting yet",
    "Advanced SEO is not needed, just the basics",
    "SEO not needed yet",
    "The hosting is not on our side",
    "SEO aap karenge",
    "SEO hum khud karein ya aap karoge?",
    "SEO nahi chahiye kya?",
    "shayad SEO hum khud karenge",
    "agar mehenga hai to hosting hum khud kar lenge",
    "SEO hum nahi karenge",
  ])("“%s” settles nothing", (text) => expect(find(text)).toEqual([]));

  it("a topic that is the work itself is never left out", () => {
    expect(find("We don't need content for the home page. We don't need content.", "content")).toEqual([]);
    expect(find("We'll do the logo ourselves", "design_branding")).toEqual([]);
    expect(find("We'll do the logo ourselves")).toEqual([["brand", "client", "We'll do the logo ourselves"]]);
  });
});

describe("in the review", () => {
  it("is Confirmed with the client's words, Not included, and not asked about", async () => {
    const text = `${SITE}We will handle SEO ourselves.`;
    const r = await read(text);
    expect(topic(r, "seo")).toEqual([["confirmed", "SEO: Handled by the client", "We will handle SEO ourselves"]]);
    const out = outOf(r, text);
    expect(out[0]).toEqual({ id: "own-seo", text: "SEO (handled by the client)", reason: "We will handle SEO ourselves", by: "client", status: "out" });
    expect(out.filter((e) => /SEO/.test(e.text))).toHaveLength(1);
    const brief = briefToText(buildBrief(r.items, r.projectType, out), "plain");
    expect(brief).toContain("- Search visibility: SEO: Handled by the client");
    expect(brief).toContain("- Not included: SEO (handled by the client)");
    expect(r.questions.some((q) => /google search|seo/i.test(q.text))).toBe(false);
  });

  it("two topics of one sentence are two points with the same quote", async () => {
    const r = await read(`${SITE}Hosting and maintenance are on our side.`);
    expect(topic(r, "hosting_domain")[0]).toEqual(["confirmed", "Hosting: Handled by the client", "Hosting and maintenance are on our side"]);
    expect(topic(r, "maintenance")[0]).toEqual(["confirmed", "Maintenance after launch: Handled by the client", "Hosting and maintenance are on our side"]);
    expect(new Set(r.items.map((i) => i.id)).size).toBe(r.items.length);
  });

  it("“after launch” in it is not a mention of support", async () => {
    expect(topic(await read(`${SITE}We will handle SEO ourselves after launch.`), "maintenance")[0][0]).toBe("missing");
  });

  it("asking for it as well keeps it open", async () => {
    expect(topic(await read(`${SITE}We need hosting set up. We will handle hosting ourselves next year.`), "hosting_domain")[0][0]).toBe("unclear");
  });

  it("the client's later words win, both ways", async () => {
    const owns = await read(`${SITE}Also SEO.`, { reply: "SEO hum khud karenge." });
    expect(topic(owns, "seo")).toEqual([["confirmed", "SEO: Handled by the client", "SEO hum khud karenge"]]);
    expect(owns.items.find((i) => i.checklistField === "seo")?.origin).toBe("reply");
    const asks = await read(`${SITE}We will handle SEO ourselves.`, { reply: "Actually, please do the SEO too." });
    expect(topic(asks, "seo").map(([l]) => l)).toEqual(["unclear"]);
  });

  it("only the client's messages count in a conversation", async () => {
    const say = (author: "client" | "me", text: string, n: number) => ({ id: `m${n}`, author, text });
    const r = await analyze({ text: "", messages: [say("client", `${SITE}Hosting bhi.`, 1), say("me", "We will handle hosting ourselves.", 2), say("client", "SEO ki zarurat nahi.", 3)] }, { provider: null, now: NOW });
    expect(topic(r, "hosting_domain")[0][0]).toBe("unclear");
    expect(r.items.find((i) => i.checklistField === "seo")).toMatchObject({ label: "confirmed", text: "SEO: Not needed", messageId: "m3" });
  });

  it("a store's shipping done by the client is no feature to build", async () => {
    const text = "Online store for candles, 40 products. We will handle shipping ourselves. Hosting hum khud dekh lenge.";
    const r = await read(text);
    expect(topic(r, "shipping")).toEqual([["confirmed", "Shipping: Handled by the client", "We will handle shipping ourselves"]]);
    expect(buildChecklist(r.items).flatMap((g) => g.entries).some((i) => /Shipping/.test(i.text))).toBe(false);
    expect(r.summary).not.toMatch(/Shipping/);
    expect(r.questions.some((q) => /where will you deliver|shipping/i.test(q.text))).toBe(false);
    // The store's checklist has no hosting topic. What the client said about it still counts.
    expect(outOf(r, text).slice(0, 2).map((e) => e.text).sort()).toEqual(["Hosting (handled by the client)", "Shipping (handled by the client)"]);
  });

  it("photos done by the client leave the text open", async () => {
    const text = `${SITE}We'll do the photos ourselves.`;
    expect(outOf(await read(text), text).slice(0, 2).map((e) => [e.text, e.status])).toEqual([["Photos (handled by the client)", "out"], ["Writing the page text", "open"]]);
  });

  it("when the user changes the point, it is open again", async () => {
    const r = await read(`${SITE}We will handle SEO ourselves.`);
    const items = r.items.map((i) => (i.owned ? { ...i, label: "unclear" as const, changedFrom: { label: i.label, text: i.text } } : i));
    expect(buildExclusions({ type: r.projectType, text: SITE, items }).some((e) => e.by === "client")).toBe(false);
    const seo = items.find((i) => i.checklistField === "seo")!.id;
    expect(buildQuestions(items.filter((i) => i.id === seo), r.projectType).map((q) => q.resolves)).toEqual([[seo]]);
  });
});

describe("the AI review", () => {
  const text = `${SITE}We will handle SEO ourselves. Hosting and maintenance are on our side.`;
  const item = (ref: string, label: "confirmed" | "unclear" | "missing", field: string | null, words: string, quote: string | null) => ({ ref, category: "technical" as const, label, text: words, quote, reason: null, checklistField: field, from: "request" as const });
  const output: ModelOutput = {
    projectType: "website",
    summary: "",
    items: [
      item("i1", "unclear", "seo", "SEO", "SEO"),
      item("i2", "confirmed", null, "Client handles hosting", "Hosting and maintenance are on our side"),
      item("i3", "missing", "maintenance", "Maintenance", null),
      item("i4", "missing", "cms", "CMS", null),
    ],
    questions: [
      { priority: 2, text: "Which keywords matter most for your SEO?", resolves: ["i1"] },
      { priority: 2, text: "Who will provide hosting and update the site?", resolves: ["i4"] },
    ],
  };
  it("gets the same answer, whatever the AI made of it", async () => {
    const r = await analyze({ text }, { provider: { name: "gemini", model: "test", generate: async () => ({ json: output }) }, now: NOW, cache: new AnswerCache(), log: () => {} });
    expect(r.items.filter((i) => i.owned).map((i) => i.text).sort()).toEqual(["Hosting: Handled by the client", "Maintenance after launch: Handled by the client", "SEO: Handled by the client"]);
    expect(r.items.some((i) => i.text === "Client handles hosting")).toBe(false);
    for (const f of ["seo", "maintenance", "hosting_domain"]) expect(topic(r, f)).toHaveLength(1);
    expect(r.questions.some((q) => /seo|hosting/i.test(q.text))).toBe(false);
    expect(r.meta.verifiedQuotes).toBe(r.meta.totalQuotes);
  });
});

describe("the AI review: a topic that is only named", () => {
  type Item = ModelOutput["items"][number];
  const said = (quote: string, checklistField: string | null, more: Partial<Item> = {}): Item => ({ ref: `i${quote.length}${checklistField}`, category: "technical", label: "confirmed", text: quote, quote, reason: null, checklistField, from: "request", ...more });
  const review = (text: string, items: Item[], reply?: string) =>
    analyze({ text, reply }, { provider: { name: "gemini", model: "test", generate: async () => ({ json: { projectType: "website", summary: "", items, questions: [] } satisfies ModelOutput }) }, now: NOW, cache: new AnswerCache(), log: () => {} });

  // Word for word what the live AI answered on 29 December 2026: all five were Confirmed.
  it.each([
    ["Website for a bakery with a menu and a contact form. Also SEO, hosting and maintenance.", [["Also SEO", "seo"], ["hosting", "hosting_domain"], ["maintenance", "maintenance"]]],
    ["We need a website for a florist with basic SEO setup. Content to be discussed.", [["basic SEO setup", "seo"]]],
    ["Bakery ki website chahiye, basic SEO setup aur hosting bhi chahiye. Maintenance ka bhi batana.", [["basic SEO setup", "seo"], ["hosting bhi", "hosting_domain"]]],
  ])("%s", async (text, quotes) => {
    const r = await review(text, quotes.map(([q, f]) => said(q, f)));
    for (const [quote, field] of quotes) {
      expect(topic(r, field)).toEqual([["unclear", quote, quote]]);
      expect(r.items.find((i) => i.checklistField === field)?.reason).toBe("Mentioned, but not spelled out clearly enough to price");
    }
  });

  it("also without a topic from the AI, in a list, or in a reply", async () => {
    const r = await review(`${SITE}We need SEO, hosting and a blog.`, [said("SEO", null), said("We need SEO, hosting and a blog", "hosting_domain")]);
    expect(topic(r, "seo").map(([l]) => l)).toEqual(["unclear"]);
    expect(topic(r, "hosting_domain").map(([l]) => l)).toEqual(["unclear"]);
    expect(topic(await review(SITE, [said("SEO bhi chahiye", "seo", { from: "reply" })], "SEO bhi chahiye."), "seo").map(([l]) => l)).toEqual(["unclear"]);
  });

  it.each([
    ["Hosting must be in the EU.", "Hosting must be in the EU", "hosting_domain"],
    ["We own the domain brightsmiles.co.uk.", "own the domain brightsmiles.co.uk", "hosting_domain"],
    ["Basic SEO setup for 10 pages.", "Basic SEO setup for 10 pages", "seo"],
    ["Monthly maintenance please.", "Monthly maintenance", "maintenance"],
    ["You will get all texts and images from us.", "You will get all texts and images from us", "content_owner"],
    ["We need a logo design too.", "logo design", null],
  ])("“%s” says more than the name, so it stays Confirmed", async (text, quote, field) => {
    const r = await review(`${SITE}${text}`, [said(quote, field, field ? {} : { category: "deliverables" })]);
    expect(r.items.find((i) => i.quote?.includes(quote))?.label).toBe("confirmed");
  });

  it("the question about it is asked again", async () => {
    const text = "Website for a clinic with online booking, 5 pages: Home, Team, Prices, Blog and Contact. Budget £2,000, half in advance. Launch 12 March 2027. Also hosting.";
    expect((await review(text, [said("Also hosting", "hosting_domain")])).questions.some((q) => /hosting/i.test(q.text))).toBe(true);
  });
});
