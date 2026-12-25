import { describe, expect, it } from "vitest";
import { carryOver, isSameRequest, toDeleted } from "@/lib/carry-over";
import { assignStableIds } from "@/lib/ids";
import type { ReviewItem } from "@/lib/types";

const REQUEST = "We need a website with a contact form. Budget is £3,000. Launch by 1 March 2027.";
const mk = (o: Partial<ReviewItem>): ReviewItem => ({ id: "x", category: "budget", label: "confirmed", text: o.quote ?? "t", source: "model", ...o });
const ids = (items: ReviewItem[]) => assignStableIds(items).items;
const budget = () => mk({ quote: "£3,000", checklistField: "budget" });
const base = { deleted: [], type: "website" as const, request: REQUEST };

describe("carryOver", () => {
  it("keeps an edit when the model quotes slightly more words", () => {
    const [p] = ids([budget()]);
    const edited = { ...p, text: "£3,000 plus VAT", changedFrom: { label: p.label, text: p.text } };
    const next = ids([mk({ quote: "is £3,000", checklistField: "budget" })]);
    const out = carryOver({ ...base, previous: [edited], next });
    expect(out.filter((i) => i.checklistField === "budget")).toMatchObject([{ text: "£3,000 plus VAT", changedFrom: { text: "is £3,000" } }]);
  });

  it("a deleted point and its topic stay away", () => {
    const [p] = ids([budget()]);
    const out = carryOver({ ...base, previous: [], next: ids([budget()]), deleted: [toDeleted(p)] });
    expect(out.some((i) => i.checklistField === "budget")).toBe(false);
  });

  it("drops an edited point whose words are gone from the request", () => {
    const [p] = ids([budget()]);
    const edited = { ...p, label: "unclear" as const, changedFrom: { label: p.label, text: p.text } };
    const out = carryOver({ ...base, previous: [edited], next: [], request: "We need a website with a contact form." });
    expect(out.filter((i) => i.checklistField === "budget").map((i) => i.label)).toEqual(["missing"]);
  });

  it("the client's reply replaces an edited single-answer point the analysis dropped", () => {
    const [p] = ids([budget()]);
    const edited = { ...p, label: "unclear" as const, changedFrom: { label: p.label, text: p.text } };
    const next = ids([mk({ quote: "£4,000", checklistField: "budget", origin: "reply" })]);
    const out = carryOver({ ...base, previous: [edited], next, reply: "Make it £4,000" });
    expect(out.filter((i) => i.checklistField === "budget").map((i) => i.quote)).toEqual(["£4,000"]);
  });

  it("points the user added always stay", () => {
    const mine = mk({ id: "u-1", source: "user", category: "features", text: "Two languages" });
    expect(carryOver({ ...base, previous: [mine], next: [] })).toContainEqual(mine);
  });
});

describe("isSameRequest", () => {
  it("tells an edited request from another client's message", () => {
    expect(isSameRequest(REQUEST, `${REQUEST} We also want a blog.`)).toBe(true);
    expect(isSameRequest(REQUEST, "Hello, we are a fitness studio and want an app for iOS and Android.")).toBe(false);
  });
});
