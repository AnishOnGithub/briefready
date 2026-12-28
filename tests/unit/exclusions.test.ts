import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { briefToText, buildBrief } from "@/lib/brief";
import { agreedOut, ASSUMPTIONS, buildExclusions, includedId, includedPoint } from "@/lib/exclusions";
import { runRules } from "@/lib/pipeline";
import { buildResult } from "@/lib/pipeline";
import { PROJECT_TYPES } from "@/lib/schemas";
import type { ModelOutput, ProjectType, ReviewItem } from "@/lib/types";
import { newVersion, sameAsLast } from "@/lib/versions";

const list = (type: ProjectType, text = "", items: ReviewItem[] = []) => buildExclusions({ type, text, items }).map((e) => e.id);

describe("things clients often assume are included", () => {
  it.each<[ProjectType, string[]]>([
    ["website", ["photography", "copy", "renewals", "seo", "updates"]],
    ["online_store", ["photography", "copy", "data_entry", "renewals", "seo", "updates"]],
    ["mobile_app", ["store_fees", "backend_hosting", "admin_panel", "os_updates"]],
    ["web_app", ["server_cost", "data_entry", "training", "mobile_version", "updates"]],
    ["design_branding", ["printing", "extra_concepts", "other_sources", "licences"]],
    ["content", ["images", "publishing", "seo", "translation"]],
    ["other", ["third_party", "travel", "support"]],
  ])("%s", (type, ids) => expect(list(type)).toEqual(ids));

  it("every one reads well as a question and has a one-line reason", () => {
    for (const a of PROJECT_TYPES.flatMap((t) => ASSUMPTIONS[t])) {
      expect(a.text, a.key).not.toMatch(/[.;:]$/);
      expect(a.text.split(" ").length, a.text).toBeLessThanOrEqual(10);
      expect(a.reason.length, a.reason).toBeLessThanOrEqual(60);
    }
  });

  it("leaves out what the client did mention", () => {
    expect(list("website", "We need a site. We will send all photos and text. It must rank on Google.")).toEqual(["renewals", "updates"]);
    expect(list("mobile_app", "We need an app with an admin dashboard")).not.toContain("admin_panel");
    expect(list("design_branding", "A logo for our printed menus")).not.toContain("printing");
  });

  it("leaves out what the review already settles", () => {
    const items: ReviewItem[] = [{ id: "u1", category: "technical", label: "confirmed", text: "Support after launch: six months", source: "user", checklistField: "maintenance" }];
    expect(list("website", "", items)).not.toContain("updates");
  });

  it("the user's decisions: out, dismissed, and included as a deliverable of their own", () => {
    const [photos, copy, renewals] = buildExclusions({ type: "website", text: "", items: [] });
    const point = includedPoint(photos);
    expect(point).toMatchObject({ id: includedId("photography"), category: "deliverables", source: "user", label: "confirmed" });
    const after = buildExclusions({ type: "website", text: "", items: [point], decisions: [{ id: copy.id, status: "out" }, { id: renewals.id, status: "dismissed" }] });
    expect(after.map((e) => [e.id, e.status])).toEqual([["copy", "out"], ["seo", "open"], ["updates", "open"]]);
    const text = briefToText(buildBrief([point], "website", after), "plain");
    expect(text).toContain("Product or stock photography (added by you)");
    expect(text).toContain("Out of scope (confirm with client)\n----------------------------------\n- Not included: Writing the page text\n- To confirm: is SEO beyond the basic setup included?");
    expect(text).not.toContain("renewal");
    expect(briefToText(buildBrief([point], "website", after), "markdown")).toContain("## Out of scope (confirm with client)\n- Not included: Writing the page text");
    // Deleting the point brings the question back.
    expect(list("website", "", [])).toContain("photography");
  });

  it("a decision stays when a later message mentions it", () => {
    const e = buildExclusions({ type: "website", text: "photos please", items: [], decisions: [{ id: "photography", status: "out" }] });
    expect(e[0]).toMatchObject({ id: "photography", status: "out" });
  });

  it("agreeing remembers what is not included, and a change of mind is a change", () => {
    const items: ReviewItem[] = [{ id: "a", category: "deliverables", label: "confirmed", text: "A website", source: "user" }];
    const out = agreedOut(buildExclusions({ type: "website", text: "", items, decisions: [{ id: "copy", status: "out" }] }));
    const v1 = newVersion(items, [], 1, out);
    expect(v1.items.map((i) => i.text)).toEqual(["A website", "Not included: Writing the page text"]);
    expect(sameAsLast(items, [v1], out)).toBe(true);
    expect(sameAsLast(items, [v1], [])).toBe(false);
  });
});

describe("AI suggestions", () => {
  const REQUEST = "We need a website for our bakery with an online booking form.";
  const output = (notIncluded: ModelOutput["notIncluded"]): ModelOutput => ({
    projectType: "website",
    summary: "",
    items: [{ ref: "i1", category: "features", label: "confirmed", text: "Online booking form", quote: "online booking form", reason: null, checklistField: "features", from: "request" }],
    questions: [],
    notIncluded,
  });
  const review = (notIncluded: ModelOutput["notIncluded"]) => {
    const r = buildResult({ sources: { request: REQUEST }, rules: runRules(REQUEST), mode: "full", modelOutput: output(notIncluded), startedAt: 0 });
    return { r, ai: buildExclusions({ type: r.projectType, text: REQUEST, items: r.items, suggestions: r.suggestions }).filter((e) => e.by === "ai") };
  };

  it("are listed as suggestions, never as points", () => {
    const { r, ai } = review([{ text: "Google Business Profile setup", reason: "Local customers search there first" }]);
    expect(ai).toEqual([{ id: expect.stringMatching(/^ai-/), text: "Google Business Profile setup", reason: "Local customers search there first", by: "ai", status: "open" }]);
    expect(r.items.some((i) => /Business Profile/.test(i.text))).toBe(false);
    const line = briefToText(buildBrief(r.items, r.projectType, ai), "plain").split("\n").at(-1);
    expect(line).toBe("- To confirm: is Google Business Profile setup included?");
  });

  it("at most three, without repeats, known ones, or what the client asked for", () => {
    const why = "Often assumed";
    const { ai } = review([
      { text: "SEO services", reason: why },
      { text: "An online booking form", reason: why },
      { text: "Email account setup", reason: why },
    ]);
    expect(ai.map((e) => e.text)).toEqual(["Email account setup"]);
    expect(review(["a setup", "b setup", "c setup", "d setup"].map((t) => ({ text: `Email ${t}`, reason: why }))).r.suggestions).toHaveLength(3);
    expect(review([{ text: "Email setup", reason: why }, { text: "Email  setup.", reason: why }]).ai).toHaveLength(1);
  });

  const store = "We need an online store for our candle brand with a wishlist.";
  const suggested = (request: string, texts: string[]) => {
    const suggestions = texts.map((text) => ({ text, reason: "Often assumed" }));
    const r = buildResult({ sources: { request }, rules: runRules(request), mode: "rules_only", startedAt: 0 });
    return buildExclusions({ type: r.projectType, text: request, items: r.items, suggestions }).filter((e) => e.by === "ai").map((e) => e.text);
  };

  it.each(["Shipping partner integration", "Courier account setup", "GST invoicing setup", "Tax calculation", "Returns and refunds policy", "Payment gateway setup", "Logo design", "Inventory management training"])("a store: %s repeats a point of the checklist", (text) => {
    expect(suggested(store, [text])).toEqual([]);
  });

  it("what the checklist does not ask about stays, and the same idea twice is one", () => {
    expect(suggested(store, ["Privacy policy and terms pages", "Google Business Profile setup", "Email newsletter setup"])).toEqual(["Privacy policy and terms pages", "Google Business Profile setup", "Email newsletter setup"]);
    expect(suggested(store, ["Email newsletter setup", "Setup of an email newsletter tool"])).toEqual(["Email newsletter setup"]);
    // A website's checklist has no shipping topic.
    expect(suggested("We need a website for our pottery studio.", ["Courier account setup"])).toEqual(["Courier account setup"]);
  });

  it("an answer without them, or with a broken one, is still a good review", () => {
    expect(review(undefined).r.suggestions).toBeUndefined();
    expect(review([{ text: "", reason: "" }, { text: "x".repeat(300), reason: "too long" }]).r.suggestions).toBeUndefined();
  });

  it("the rule-based review has none", async () => {
    const r = await analyze({ text: REQUEST }, { provider: null });
    expect(r.suggestions).toBeUndefined();
  });
});
