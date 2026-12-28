import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { hinglishRemovals } from "@/lib/removals";

const targets = (text: string) => hinglishRemovals(text).map((r) => r.target);

describe("removals in Hinglish", () => {
  it.each([
    ["admin panel ki zarurat nahi hai", ["admin panel"]],
    ["admin panel ki jarurat nahin", ["admin panel"]],
    ["bhai ab live chat nahi chahiye", ["live chat"]],
    ["blog hata do", ["blog"]],
    ["blog ko abhi hatao please", ["blog"]],
    ["UPI mat daalo", ["UPI"]],
    ["newsletter mat dalo", ["newsletter"]],
    ["newsletter ki need nahi", ["newsletter"]],
    ["photo gallery skip kar do", ["photo gallery"]],
    ["photo gallery remove kardo", ["photo gallery"]],
    ["live chat add karne ki zarurat nahi hai", ["live chat"]],
    ["blog, newsletter aur live chat hata do", ["live chat", "newsletter", "blog"]],
    ["online shop add kar do aur newsletter hata do", ["newsletter"]],
    ["admin panel mein login nahi chahiye", ["login"]],
  ])("%s", (text, want) => expect(targets(text)).toEqual(want));

  it.each([
    "blog mat hatao",
    "blog hatane ki zarurat nahi hai",
    "blog change karne ki zarurat nahi hai",
    "blog nahi chahiye kya?",
    "budget 80k se zyada nahi chahiye",
    "admin panel bhi chahiye",
    "We need a blog and a login",
  ])("not a removal: %s", (text) => expect(targets(text)).toEqual([]));

  it("the span holds the thing and the verb", () => {
    const text = "Theek hai. Aur admin panel ki zarurat nahi hai, thanks";
    const [r] = hinglishRemovals(text);
    expect(text.slice(r.span.start, r.span.end)).toBe("admin panel ki zarurat nahi hai");
  });

  it("a first request that says no to a feature does not confirm it", async () => {
    const { items } = await analyze({ text: "Website chahiye with a blog and photo gallery. Admin panel ki zarurat nahi hai. Live chat nahi chahiye." }, { provider: null, now: () => Date.parse("2026-12-28T12:00:00Z") });
    const confirmed = items.filter((i) => i.label === "confirmed").map((i) => i.text);
    expect(confirmed).toEqual(expect.arrayContaining(["Blog", "Photo gallery"]));
    expect(confirmed.join()).not.toMatch(/admin|chat/i);
  });
});
