import { describe, expect, test } from "vitest";
import { analyze } from "@/lib/analyze";
import { briefToText, buildBrief } from "@/lib/brief";
import { nameSender } from "@/lib/details";
import { buildExclusions } from "@/lib/exclusions";
import { withoutOurQuestions } from "@/lib/our-words";
import { buildQuestions } from "@/lib/questions";
import { answersText, decodeShared, encodeShared, LONG_LINK, pack } from "@/lib/share";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const TEXT = "We need a website for our pottery studio with a contact form. Something modern. SECRETWORD aside, launch by 30 June 2027. Budget around ₹3 lakh.";
async function make(text = TEXT) {
  const r = await analyze({ text }, { provider: null, now: () => NOW });
  const items = [...r.items, { id: "u-1", category: "features" as const, label: "confirmed" as const, text: "Gift cards", source: "user" as const }];
  const exclusions = buildExclusions({ type: r.projectType, text, items, decisions: [{ id: "seo", status: "out" }] });
  return { items, brief: buildBrief(items, r.projectType, exclusions), questions: buildQuestions(items, r.projectType) };
}
const DECODED = async (o: Parameters<typeof pack>[0]) => (await decodeShared((await encodeShared(pack(o)))!))!;

describe("a brief inside its link", () => {
  test("comes out as it went in, in the sender's name", async () => {
    const { brief, questions } = await make();
    const out = await DECODED({ brief, questions, by: "Rao Studio", to: " Mina’s Pottery " });
    expect(out).toMatchObject({ by: "Rao Studio", to: "Mina’s Pottery", questions: questions.map((q) => q.text) });
    expect(briefToText(out.brief, "plain")).toBe(nameSender(briefToText(brief, "plain"), "Rao Studio"));
    expect(briefToText(out.brief, "plain")).toContain("Gift cards (added by Rao Studio)");
    expect(briefToText((await DECODED({ brief, questions })).brief, "plain")).toContain("Gift cards (added by the sender)");
  });

  test("the request and its quotes are left out unless they are asked for", async () => {
    const { brief, questions, items } = await make();
    const without = pack({ brief, questions });
    expect(JSON.stringify(without)).not.toContain("SECRETWORD");
    expect((await DECODED({ brief, questions })).original).toBeUndefined();
    const out = await DECODED({ brief, questions, original: { text: TEXT, items } });
    expect(out.original!.text).toBe(TEXT);
    expect(out.original!.quotes).toContainEqual(["Contact form", "contact form"]);
  });

  test("safe in an address, and a usual brief stays under the length that apps cut", async () => {
    const { brief, questions } = await make();
    const hash = (await encodeShared(pack({ brief, questions, by: "Rao Studio", to: "Mina" })))!;
    expect(hash).toMatch(/^#b=[A-Za-z0-9_-]+$/);
    expect(hash.length).toBeLessThan(LONG_LINK);
  });

  test("far too long: no link", async () => {
    const { brief, questions, items } = await make();
    let noise = "";
    for (let i = 0, x = 1; i < 90_000; i++) noise += String.fromCharCode(33 + ((x = (x * 48271) % 2147483647) % 90));
    expect(await encodeShared(pack({ brief, questions, original: { text: noise, items } }))).toBeNull();
  });

  test.each(["", "#", "#b=", "#b=abc", "#b=%%%", "#c=abc", `#b=${"A".repeat(70_000)}`])("a broken link holds nothing: %.12s", async (hash) => {
    expect(await decodeShared(hash)).toBeNull();
  });

  test("cut, changed or huge contents are refused", async () => {
    const { brief, questions } = await make();
    const d = pack({ brief, questions });
    const hash = (await encodeShared(d))!;
    expect(await decodeShared(hash.slice(0, -40))).toBeNull();
    expect(await decodeShared((await encodeShared({ ...d, v: 2 as 1 }))!)).toBeNull();
    expect(await decodeShared((await encodeShared({ ...d, t: "x".repeat(600) }))!)).toBeNull();
    // 390 KB of one letter fits in a short link; half a megabyte is not unpacked.
    const bomb = await encodeShared({ ...d, s: "a".repeat(500_000) });
    expect(bomb && bomb.length < 5000 && (await decodeShared(bomb))).toBeNull();
  });
});

test("the answers can be pasted back: our questions are taken out again", async () => {
  const { questions } = await make();
  const qs = questions.map((q) => q.text);
  const text = answersText(qs, ["Home and shop", "", "  Yes  "]);
  expect(text).toBe(`1. ${qs[0]}\nHome and shop\n\n2. ${qs[2]}\nYes`);
  expect(withoutOurQuestions(text, qs)).toBe("Home and shop\n\nYes");
  expect(answersText(qs, [])).toBe("");
});
