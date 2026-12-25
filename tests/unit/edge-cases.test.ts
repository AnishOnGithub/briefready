import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { buildQuestions } from "@/lib/questions";
import { redact } from "@/lib/redact";
import { loadFixtures } from "@/scripts/fixtures";
import type { Message } from "@/lib/types";

const now = () => Date.parse("2026-12-21T12:00:00Z");
const review = (text: string) => analyze({ text }, { provider: null, now });

const ODD: Record<string, string> = {
  "one word": "Logo",
  "one character": "?",
  emoji: "🚀🚀 App pls 🙏 budget ₹80k 👨‍👩‍👧‍👦",
  Hindi: "हमें अपनी बेकरी के लिए वेबसाइट चाहिए। बजट ₹50,000 है।",
  Hinglish: "Bhai website banana hai, budget 50k, Diwali se pehle chahiye",
  "pasted HTML": "<div class='x'><p>We need a <b>website</b></p><script>alert(1)</script></div>",
  "a web address only": "https://example.com/very/long?query=1&budget=5000",
  "no spaces": "x".repeat(8_000),
  "only punctuation": "...,,,!!!???".repeat(300),
  "right to left": "نحتاج إلى موقع ويب بميزانية 5000 دولار",
  "control characters": "We need\u0000 a website\u200b with a blog\ufeff",
  "Windows line ends": "We need a website\r\n\r\nBudget: £900\r\n",
};

describe("text nobody planned for", () => {
  it.each(Object.entries(ODD))("%s: a review with questions, and every quote in the text", async (_n, text) => {
    const r = await review(text);
    expect(r.items.length).toBeGreaterThan(0);
    expect(buildQuestions(r.items, r.projectType, []).length).toBeGreaterThan(0);
    for (const i of r.items) if (i.span) expect(text.slice(i.span.start, i.span.end)).toBe(i.quote);
    expect(() => redact(text)).not.toThrow();
  });

  it("reviews 40 messages of 500 characters", async () => {
    const messages = Array.from({ length: 40 }, (_, i): Message => ({ id: `m${i + 1}`, author: i % 2 ? "me" : "client", text: `Point ${i}: we need a website with a blog. `.padEnd(500, "and so on ") }));
    const r = await analyze({ text: "", messages }, { provider: null, now });
    expect(r.items.filter((i) => i.quote).every((i) => i.messageId)).toBe(true);
  });

  it("stops at the point limit instead of failing", async () => {
    const letters = "abcdefghijklmnopqrstuvwxyz";
    const text = Array.from({ length: 150 }, (_, i) => `Users can see the ${letters[i % 26]}${letters[(i * 7) % 26]}${letters[Math.floor(i / 26)]}ot list.`).join(" ");
    const r = await review(text);
    expect(r.items.length).toBeLessThanOrEqual(120);
    expect(r.items.some((i) => i.label === "missing" && i.checklistField === "budget")).toBe(true);
  });

  it("reviews 8,000 characters in under 300 ms", async () => {
    const text = loadFixtures().map((f) => f.text).join("\n\n").slice(0, 8_000);
    expect(text).toHaveLength(8_000);
    await review(text); // warm up
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t = performance.now();
      await review(text);
      times.push(performance.now() - t);
    }
    expect(times.sort((a, b) => a - b)[2]).toBeLessThan(300);
  });
});
