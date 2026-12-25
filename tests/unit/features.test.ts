import { describe, expect, it } from "vitest";
import { extractFeatures, extractPages, extractPlatforms } from "@/lib/features";

const feats = (t: string) =>
  extractFeatures(t).map((h) => {
    expect(t.slice(h.span.start, h.span.end)).toBe(h.quote);
    return [h.key, h.quote, h.hedged];
  });

describe("extractFeatures", () => {
  it("splits an ability list into separate features", () => {
    expect(feats("Members should be able to book classes, see the weekly timetable and get push notifications before a class starts.")).toEqual([
      ["booking", "book classes", false],
      ["other", "see the weekly timetable", false],
      ["notifications", "get push notifications", false],
    ]);
  });

  it("applies a hedge only to the entry it stands in", () => {
    expect(feats("Customers should be able to see our menu and maybe order cakes online. We also want a contact form.")).toEqual([
      ["other", "see our menu", false],
      ["ordering", "order cakes online", true],
      ["contact_form", "contact form", false],
    ]);
  });

  it.each(["We need an app for our members.", "We run yoga classes for students.", "Thanks for your help", "Can you let me know how much this would cost?", "No login needed.", "We don't want a blog."])("finds no feature in: %s", (t) => {
    expect(feats(t)).toEqual([]);
  });
});

describe("platforms and pages", () => {
  it.each([
    ["It should work on iOS and Android.", "iOS and Android", false],
    ["an iPhone app", "iPhone", false],
    ["We want iOS or Android", "iOS or Android", true],
    ["Maybe Android later", "Android", true],
  ])("%s", (t, quote, hedged) => expect(extractPlatforms(t)).toMatchObject({ quote, hedged }));

  it("skips a platform the client rules out", () => {
    expect(extractPlatforms("an Android app (no iPhone for now)")).toMatchObject({ quote: "Android" });
    expect(extractPlatforms("no iPhone app")).toBeNull();
  });

  it("reads a page count with its list", () => {
    expect(extractPages("a new 4-page website: Home, Treatments, About and Contact.")).toMatchObject({ quote: "4-page website: Home, Treatments, About and Contact", hedged: false });
    expect(extractPages("around 5 pages")).toMatchObject({ hedged: true });
    expect(extractPages("our home page is old")).toBeNull();
  });
});
