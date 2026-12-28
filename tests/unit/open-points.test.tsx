import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BriefView } from "@/components/OutputPanel";
import { allToText, briefToText, buildBrief } from "@/lib/brief";
import { mergeChecklist } from "@/lib/merge";
import { openPoint, openText } from "@/lib/open-point";
import type { ReviewItem } from "@/lib/types";

beforeAll(() => void vi.useFakeTimers({ now: Date.parse("2026-12-28T12:00:00Z") }));
afterAll(() => void vi.useRealTimers());

const unclear = (checklistField: string | undefined, category: ReviewItem["category"], quote: string, more: Partial<ReviewItem> = {}): ReviewItem => ({ id: `u-${quote}`, category, label: "unclear", text: quote, quote, source: "model", checklistField, ...more });
const say = (...a: Parameters<typeof unclear>) => openText(openPoint(unclear(...a)));

/** The points of the reported request, as the AI labelled them. */
const ITEMS = mergeChecklist(
  [
    { id: "pay", category: "features", label: "confirmed", text: "Payment gateway", quote: "payment gateway chahiye", source: "model", checklistField: "features" },
    unclear("budget", "budget", "budget 50-60k tak", { text: "Budget 50-60k" }),
    unclear("deadline", "timeline", "diwali se pehle", { text: "Before Diwali" }),
  ],
  "website",
);
const BRIEF = buildBrief(ITEMS, "website");

describe("Unclear points in the brief", () => {
  it("plain text", () => expect(briefToText(BRIEF, "plain")).toMatchSnapshot());
  it("Markdown", () => expect(briefToText(BRIEF, "markdown")).toMatchSnapshot());
  it(".md download", () => expect(allToText(BRIEF, ITEMS, [], "markdown")).toMatchSnapshot());
  it("print and PDF", () => expect(renderToStaticMarkup(<BriefView brief={BRIEF} />).replace(/ class="[^"]*"/g, "").replace(/(<\/(?:section|div|p|h2|h3)>)/g, "$1\n")).toMatchSnapshot());
  it("on screen each one is a button that can be filled in; only Missing topics are empty", () => {
    const html = renderToStaticMarkup(<BriefView brief={BRIEF} onFill={() => null} onFillOpen={() => null} />);
    expect(html).toContain('aria-label="Unclear, fill in: Budget range: 50–60k · to confirm: currency and whether this is the ceiling"');
    expect(html).toContain('aria-label="Unclear, fill in: Deadline date: before Diwali (about 29 Oct 2027) · to confirm: exact date"');
    expect(html).not.toMatch(/To be confirmed, fill in: (?:Budget|Deadline)/);
    expect(html).toContain("To be confirmed, fill in: Page list");
  });
});

describe("what is left to confirm", () => {
  it.each([
    [say("budget", "budget", "around £15,000"), "around £15,000 · to confirm: whether this is the ceiling"],
    [say("budget", "budget", "40-50k ke around"), "around 40–50k · to confirm: currency and whether this is the ceiling"],
    [say("budget", "budget", "3 lakh tak"), "up to 3 lakh · to confirm: whether this is the ceiling"],
    [say("budget", "budget", "minimum $500"), "at least $500 · to confirm: the ceiling"],
    [say("budget", "budget", "Budget is flexible"), "“Budget is flexible” · to confirm: an amount"],
    [say("deadline", "timeline", "before March 15"), "before 15 March 2027 (year assumed) · to confirm: whether this is a fixed date"],
    [say("deadline", "timeline", "launch ASAP"), "“ASAP” · to confirm: exact date"],
    [say("deadline", "timeline", "April end tak chahiye"), "April end · to confirm: exact date"],
    [say("brand_refs", "constraints", "look clean", { text: "Look and feel: clean" }), "Look and feel: clean · to confirm: examples of the look you mean"],
    [say("features", "features", "maybe order cakes online", { text: "Maybe order cakes online" }), "Order cakes online · to confirm: whether it is in scope"],
  ])("%s", (got, want) => expect(got).toBe(want));

  it("a bare “maybe” is not a line of its own", () => {
    const items = mergeChecklist([unclear(undefined, "features", "maybe", { vague: true, source: "rules", text: "Scope hedged with “maybe”" })], "website");
    expect(briefToText(buildBrief(items, "website"), "plain")).not.toMatch(/maybe/i);
  });
});
