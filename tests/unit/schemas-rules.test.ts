import { describe, expect, it } from "vitest";
import { AnalysisResultSchema, AnalyzeRequestSchema, ModelOutputSchema, ReviewItemSchema } from "@/lib/schemas";
import { extractBudgets, rulesOnlyItems, runRules } from "@/lib/rules";
import { redact } from "@/lib/redact";
import { SAMPLES } from "@/lib/samples";

describe("schemas", () => {
  it("rejects empty and over-long requests with human messages", () => {
    const empty = AnalyzeRequestSchema.safeParse({ text: "   " });
    expect(empty.success).toBe(false);
    expect(empty.error?.issues[0].message).toBe("Please paste a project request.");
    expect(AnalyzeRequestSchema.safeParse({ text: "x".repeat(8001) }).success).toBe(false);
    expect(AnalyzeRequestSchema.safeParse({ text: "x".repeat(8000) }).success).toBe(true);
    expect(AnalyzeRequestSchema.safeParse({}).success).toBe(false);
  });

  it("rejects unknown labels, categories and bad spans", () => {
    const ok = { id: "a", category: "budget", label: "confirmed", text: "£5k", source: "model" };
    expect(ReviewItemSchema.safeParse(ok).success).toBe(true);
    expect(ReviewItemSchema.safeParse({ ...ok, label: "probably" }).success).toBe(false);
    expect(ReviewItemSchema.safeParse({ ...ok, category: "vibes" }).success).toBe(false);
    expect(ReviewItemSchema.safeParse({ ...ok, span: { start: 5, end: 2 } }).success).toBe(false);
  });

  it("rejects malformed model output", () => {
    expect(ModelOutputSchema.safeParse({ projectType: "website", summary: "", items: [{}], questions: [] }).success).toBe(false);
    expect(ModelOutputSchema.safeParse({ projectType: "website", summary: "s", items: [], questions: [] }).success).toBe(true);
  });

  it("caps questions at 8 in a result", () => {
    const q = { id: "q", priority: 1, text: "Q?", resolves: [] };
    const r = { projectType: "website", summary: "", items: [], questions: Array(9).fill(q), vagueTerms: [], meta: { mode: "full", verifiedQuotes: 0, totalQuotes: 0, ms: 1 } };
    expect(AnalysisResultSchema.safeParse(r).success).toBe(false);
  });
});

describe("rule layer", () => {
  it("extracts exact and approximate budgets", () => {
    expect(extractBudgets("Our budget is £15,000.")[0]).toMatchObject({ text: "£15,000", approximate: false });
    expect(extractBudgets("around £15,000")[0]).toMatchObject({ text: "around £15,000", approximate: true });
    expect(extractBudgets("between $5k-$8k")[0].approximate).toBe(true);
  });

  it("builds a rules-only review whose quotes all exist in the text", () => {
    for (const s of SAMPLES) {
      const rules = runRules(s.text, new Date("2026-12-21"));
      const items = rulesOnlyItems(s.text, rules, rules.projectType.type);
      expect(items.length).toBeGreaterThan(0);
      for (const i of items) {
        expect(i.quote).toBeDefined();
        expect(s.text.slice(i.span!.start, i.span!.end)).toBe(i.quote);
      }
    }
  });

  it("marks the stated mobile app deadline as confirmed and the approximate budget as unclear", () => {
    const t = SAMPLES[1].text;
    const rules = runRules(t, new Date("2026-12-21"));
    const items = rulesOnlyItems(t, rules, "mobile_app");
    expect(items.find((i) => i.category === "timeline")).toMatchObject({ label: "confirmed", quote: "before 1 March 2027" });
    expect(items.find((i) => i.category === "budget")).toMatchObject({ label: "unclear" });
  });
});

describe("redact", () => {
  it("masks emails and phone numbers, not amounts or dates", () => {
    const r = redact("Mail priya@bakery.co.uk or call +44 7700 900123. Budget £15,000 by 01/03/2027, year 2027.");
    expect(r.text).toBe("Mail [email hidden] or call [phone hidden]. Budget £15,000 by 01/03/2027, year 2027.");
    expect(r).toMatchObject({ emails: 1, phones: 1 });
  });
});

describe("rule-based review: things that are not facts", () => {
  it("'end of January' is Unclear, not a confirmed date", async () => {
    const { runRules, factItems } = await import("@/lib/rules");
    const text = "We want it live by the end of January if possible.";
    const items = factItems(text, runRules(text, new Date("2026-12-21T12:00:00Z")));
    expect(items.map((i) => i.label)).toEqual(["unclear"]);
  });

  it("a domain inside an email address is not a hosting/domain mention", async () => {
    const { runRules, rulesOnlyItems } = await import("@/lib/rules");
    const text = "We need a website for our yoga studio. Email maya@stillwateryoga.co.uk.";
    const items = rulesOnlyItems(text, runRules(text, new Date("2026-12-21T12:00:00Z")), "website");
    expect(items.some((i) => i.checklistField === "hosting_domain")).toBe(false);
  });
});
