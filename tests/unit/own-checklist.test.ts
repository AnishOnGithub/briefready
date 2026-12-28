import { describe, expect, test } from "vitest";
import { analyze } from "@/lib/analyze";
import { briefToText, buildBrief } from "@/lib/brief";
import { carryOver, fillField, removePoint } from "@/lib/carry-over";
import { builtInFor, EXAMPLES, exportOwn, importOwn, MAX_OWN, mergeOwn, ownQuestion, type OwnItem } from "@/lib/own-checklist";
import { questionProblems, buildQuestions } from "@/lib/questions";
import { PROJECT_TYPES } from "@/lib/schemas";
import type { ProjectType, ReviewItem } from "@/lib/types";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const own = (title: string, more: Partial<OwnItem> = {}): OwnItem => ({ id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30), title, question: "", category: "constraints", types: [...PROJECT_TYPES], blocks: false, on: true, ...more });
const TEXT = "We need a website for our pottery studio with a contact form. Launch by 30 June 2027. Budget £3,000.";
async function review(text = TEXT, list: OwnItem[] = [], reply?: string) {
  const r = await analyze({ text, reply }, { provider: null, now: () => NOW });
  return { type: r.projectType, items: mergeOwn(r.items, r.projectType, list, { request: text, reply }), plain: r.items };
}
const mine = (items: ReviewItem[]) => items.filter((i) => i.own);

describe("the user's own points in a review", () => {
  test("added as Missing, tagged, with the user's question first of its weight", async () => {
    const { items, type } = await review(TEXT, [own("Insurance", { question: "Do you need us to be insured", blocks: true }), own("Office access")]);
    expect(mine(items).map((i) => [i.text, i.label, i.source])).toEqual([["Insurance", "missing", "checklist"], ["Office access", "missing", "checklist"]]);
    const qs = buildQuestions(items, type);
    expect(qs[0]).toMatchObject({ priority: 1, text: "Do you need us to be insured?" });
    expect(qs.find((q) => q.text === "Office access?")?.priority).toBe(2);
  });

  test("nothing else in the review changes, and an empty list changes nothing", async () => {
    const { items, plain } = await review(TEXT, [own("Insurance")]);
    expect(items.filter((i) => !i.own)).toEqual(plain);
    expect((await review()).items).toEqual(plain);
  });

  test("only the matching project types, and only what is switched on", async () => {
    const list = [own("App review help", { types: ["mobile_app"] }), own("Insurance", { on: false }), own("Office access", { types: ["website"] })];
    expect(mine((await review(TEXT, list)).items).map((i) => i.text)).toEqual(["Office access"]);
    const { plain } = await review();
    expect(mine(mergeOwn(plain, "mobile_app", list, { request: TEXT })).map((i) => i.text)).toEqual(["App review help"]);
  });

  test.each([
    ["Budget", "website"],
    ["Deadline?", "website"],
    ["Revision rounds", "website"],
    ["Who owns the source files?", "website"],
    ["Do you need GST invoices?", "online_store"],
  ] as [string, ProjectType][])("no duplicate of a built-in topic: %s", async (title, type) => {
    expect(builtInFor(title, type)).toBeDefined();
    const { plain } = await review();
    expect(mine(mergeOwn(plain, type, [own(title)], { request: TEXT }))).toEqual([]);
  });

  test("the same title twice gives one point", async () => {
    expect(mine((await review(TEXT, [own("Insurance", { id: "a" }), own("insurance?", { id: "b" })])).items)).toHaveLength(1);
  });

  test("named by the client: Unclear with their words, never Confirmed", async () => {
    const text = `${TEXT} We also need GST invoices from you.`;
    const [point] = mine((await review(text, [own("GST invoice needed?")])).items);
    expect(point).toMatchObject({ label: "unclear", quote: "GST invoices", quoteVerified: true });
    expect(text.slice(point.span!.start, point.span!.end)).toBe("GST invoices");
    // One of the two words is not enough.
    expect(mine((await review(`${TEXT} Send the invoice to me.`, [own("GST invoice needed?")])).items)[0].label).toBe("missing");
    // The client's reply counts too.
    expect(mine((await review(TEXT, [own("GST invoice needed?")], "Yes, a GST invoice please")).items)[0]).toMatchObject({ label: "unclear", origin: "reply" });
  });

  test("only the client's messages are quoted, with the right message", async () => {
    const { plain } = await review();
    const request = "Hello\n\nWe want insurance";
    const [p] = mine(mergeOwn(plain, "website", [own("Insurance")], { request, ranges: [{ id: "m1", start: 0, end: 5 }, { id: "m3", start: 7, end: request.length }] }));
    expect(p.messageId).toBe("m3");
  });
});

describe("answers and changes", () => {
  const list = [own("Insurance", { category: "budget" })];
  test("a row in the brief, filled in by the user", async () => {
    const { items, type } = await review(TEXT, list);
    expect(briefToText(buildBrief(items, type), "plain")).toContain("- Insurance: To be confirmed");
    const filled = fillField(items, { id: "u-1", category: "budget", field: "own:insurance", text: "Yes, up to £1m" }, type);
    expect(mine(filled)).toHaveLength(1);
    expect(briefToText(buildBrief(filled, type), "plain")).toContain("- Insurance: Yes, up to £1m (added by you)");
    expect(buildQuestions(filled, type).some((q) => /insurance/i.test(q.text))).toBe(false);
    // Asked again once the answer is deleted; not duplicated while it stands.
    expect(mine(mergeOwn(filled, type, list, { request: TEXT }))).toHaveLength(1);
    expect(mine(removePoint(filled, "u-1", { original: items, deleted: [], type }))).toMatchObject([{ label: "missing" }]);
  });

  test("a new analysis keeps the user's answer", async () => {
    const { items, type } = await review(TEXT, list);
    const filled = fillField(items, { id: "u-1", category: "budget", field: "own:insurance", text: "Yes" }, type);
    const again = carryOver({ previous: filled, next: items, deleted: [], type, request: TEXT });
    expect(mine(again)).toMatchObject([{ id: "u-1", label: "confirmed" }]);
  });

  test("a deleted point stays deleted; a changed list shows at once; an edited point stays", async () => {
    const { items, type } = await review(TEXT, list);
    expect(mine(mergeOwn(items, type, list, { request: TEXT }, new Set(["own:insurance"])))).toEqual([]);
    expect(mine(mergeOwn(items, type, [], { request: TEXT }))).toEqual([]);
    expect(mine(mergeOwn(items, type, [{ ...list[0], title: "Insurance cover" }], { request: TEXT }))[0].text).toBe("Insurance cover");
    const edited = items.map((i) => (i.own ? { ...i, label: "confirmed" as const, changedFrom: { label: i.label, text: i.text } } : i));
    expect(mine(mergeOwn(edited, type, [], { request: TEXT }))).toHaveLength(1);
  });
});

describe("the list itself", () => {
  test("three examples, switched off, that no built-in topic covers on a website", () => {
    expect(EXAMPLES.map((e) => e.on)).toEqual([false, false, false]);
    for (const e of EXAMPLES) {
      expect(builtInFor(e.title, "website")).toBeUndefined();
      expect(questionProblems(ownQuestion(e))).toEqual([]);
    }
  });
  test("export and import, without doubles", () => {
    const file = exportOwn([own("Insurance"), own("Office access")]);
    expect(importOwn(file, [])).toMatchObject({ added: 2, skipped: 0 });
    expect(importOwn(file, [own("insurance", { id: "x" })])).toMatchObject({ added: 1, skipped: 1 });
    const clash = importOwn(file, [own("Something else", { id: "insurance" })]);
    expect("items" in clash && new Set(clash.items.map((i) => i.id)).size).toBe(3);
    const many = Array.from({ length: MAX_OWN - 1 }, (_, n) => own(`Point ${n}`, { id: `p${n}` }));
    expect(importOwn(file, many)).toMatchObject({ added: 1, skipped: 1 });
  });
  test.each(["", "{}", "[1]", '{"briefready":"checklist","v":1,"items":[{"title":""}]}'])("not a checklist file: %j", (raw) => {
    expect(importOwn(raw, [])).toHaveProperty("problem");
  });
});
