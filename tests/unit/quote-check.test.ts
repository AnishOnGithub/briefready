import { describe, expect, it } from "vitest";
import { cleanQuote, findQuote, findQuoteSpans, normalise, verifyQuotes } from "@/lib/quote-check";
import type { ReviewItem } from "@/lib/types";

const item = (over: Partial<ReviewItem>): ReviewItem => ({
  id: "i1",
  category: "deliverables",
  label: "confirmed",
  text: "A website",
  source: "model",
  ...over,
});

describe("normalise", () => {
  it("maps every normalised char back to the original", () => {
    const src = "We’re  launching\n“soon” — ok";
    const n = normalise(src);
    expect(n.text).toBe(`we're launching "soon" - ok`);
    expect(n.map.length).toBe(n.text.length);
    expect(src[n.map[n.text.indexOf("soon")]]).toBe("s");
  });
});

describe("findQuoteSpans", () => {
  const text = "We need a modern website built quickly.\nIt should look clean.";

  it("finds an exact match with offsets", () => {
    const [s] = findQuoteSpans(text, "modern website");
    expect(text.slice(s.start, s.end)).toBe("modern website");
  });

  it("matches across case differences", () => {
    const [s] = findQuoteSpans(text, "Modern Website");
    expect(text.slice(s.start, s.end)).toBe("modern website");
  });

  it("matches curly vs straight quotes and apostrophes", () => {
    const t = "We’d like the “Book now” button";
    const [s] = findQuoteSpans(t, `We'd like the "Book now" button`);
    expect(t.slice(s.start, s.end)).toBe(t);
  });

  it("matches dash variants", () => {
    const t = "Budget: £5k – £8k";
    const [s] = findQuoteSpans(t, "£5k - £8k");
    expect(t.slice(s.start, s.end)).toBe("£5k – £8k");
  });

  it("matches across line breaks and extra spaces", () => {
    const [s] = findQuoteSpans(text, "built quickly. It should");
    expect(text.slice(s.start, s.end)).toBe("built quickly.\nIt should");
  });

  it("strips wrapping quotes and a trailing full stop the model adds", () => {
    expect(cleanQuote(`"modern website"`)).toBe("modern website");
    const [s] = findQuoteSpans("They want it clean", "“it clean.”");
    expect(s).toBeDefined();
  });

  it("returns every occurrence of a repeated phrase", () => {
    const t = "a contact form on the home page and a contact form on the shop page";
    expect(findQuoteSpans(t, "contact form")).toHaveLength(2);
  });

  it("does not fuzzy-match paraphrases", () => {
    expect(findQuoteSpans(text, "a modern site")).toHaveLength(0);
    expect(findQuoteSpans(text, "")).toHaveLength(0);
  });
});

describe("findQuote with repeated phrases", () => {
  it("assigns different occurrences to different items", () => {
    const t = "contact form here, contact form there";
    const used = new Set<string>();
    const a = findQuote(t, "contact form", used)!;
    const b = findQuote(t, "contact form", used)!;
    expect(a.start).not.toBe(b.start);
  });
});

describe("verifyQuotes", () => {
  const request = "We need a modern website for our bakery.";

  it("verifies found quotes and stores the span", () => {
    const r = verifyQuotes([item({ quote: "website for our bakery" })], { request });
    expect(r.items[0].quoteVerified).toBe(true);
    expect(r.items[0].label).toBe("confirmed");
    expect(request.slice(r.items[0].span!.start, r.items[0].span!.end)).toBe("website for our bakery");
    expect(r).toMatchObject({ verifiedQuotes: 1, totalQuotes: 1 });
  });

  it("never leaves an unmatched quote Confirmed: downgrades it with a badge", () => {
    const r = verifyQuotes([item({ quote: "5 pages" })], { request });
    expect(r.items[0]).toMatchObject({ label: "unclear", quoteVerified: false, downgraded: true });
    expect(r.items[0].span).toBeUndefined();
    expect(r).toMatchObject({ verifiedQuotes: 0, totalQuotes: 1 });
  });

  it("drops model items that claim a fact with no quote at all", () => {
    const r = verifyQuotes([item({ quote: undefined }), item({ id: "i2", label: "unclear", quote: "  " })], { request });
    expect(r.items).toHaveLength(0);
  });

  it("keeps missing items and strips any quote from them", () => {
    const r = verifyQuotes([item({ label: "missing", quote: "anything", text: "Budget" })], { request });
    expect(r.items[0].quote).toBeUndefined();
    expect(r.totalQuotes).toBe(0);
  });

  it("checks reply quotes against the reply text", () => {
    const r = verifyQuotes(
      [item({ quote: "five pages", origin: "reply" }), item({ id: "i2", quote: "five pages" })],
      { request, reply: "We need five pages." },
    );
    expect(r.items[0].quoteVerified).toBe(true);
    expect(r.items[1].quoteVerified).toBe(false);
  });

  it("leaves user items untouched", () => {
    const u = item({ source: "user", quote: undefined });
    expect(verifyQuotes([u], { request }).items[0]).toEqual(u);
  });
});
