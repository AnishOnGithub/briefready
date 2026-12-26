import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AnswerCache } from "@/lib/ai/cache";
import { analyze } from "@/lib/analyze";
import { carryOver } from "@/lib/carry-over";
import { needsCheck } from "@/lib/confidence";
import { computeReadiness } from "@/lib/readiness";
import type { ModelItem, ModelOutput, ReviewItem } from "@/lib/types";
import { loadFixtures } from "@/scripts/fixtures";
import { liveReport, loadLive, loadServed, servedReport } from "@/scripts/live-report";
import { runFixture } from "@/scripts/run";
import { fakeProvider, recordedOutput } from "../helpers/ai";

const item = (o: Partial<ModelItem>): ModelItem => ({ ref: "i1", category: "budget", label: "confirmed", text: "A point", quote: null, reason: null, checklistField: "budget", from: "request", ...o });
const answer = (...items: Partial<ModelItem>[]): ModelOutput => ({ projectType: "website", summary: "", items: items.map((i, n) => item({ ref: `i${n}`, ...i })), questions: [] });
const review = async (text: string, out: ModelOutput, reply?: string) => (await analyze({ text, reply }, { provider: fakeProvider(out), cache: new AnswerCache() })).items;
const flagged = (items: ReviewItem[]) => items.filter((i) => i.check).map((i) => [i.checklistField, i.check!.kind]);

describe("“Check this” flags", () => {
  it("Confirmed on words that hedge", async () => {
    const items = await review("We need a website with a modern look. Budget is £900.", answer({ quote: "£900" }, { category: "content_responsibilities", checklistField: "brand_refs", text: "Look", quote: "a modern look" }));
    expect(flagged(items)).toEqual([["brand_refs", "hedged"]]);
    expect(items.find((i) => i.check)!.check!.why).toContain("“modern”");
  });

  it("Missing although the rules found an answer", async () => {
    const items = await review("We need a website on WordPress.", answer({ label: "missing", category: "technical", checklistField: "cms", text: "Editing needs" }));
    expect(flagged(items)).toContainEqual(["cms", "missed"]);
  });

  it("the AI and the rules disagree, in both directions", async () => {
    expect(flagged(await review("A website for £900, give or take.", answer({ quote: "£900" })))).toContainEqual(["budget", "disagree"]);
    expect(flagged(await review("A website. Budget is £900.", answer({ label: "unclear", quote: "£900" })))).toContainEqual(["budget", "disagree"]);
  });

  it("a quote that matched only after normalising", async () => {
    expect(flagged(await review("A website. Budget’s £900 – firm.", answer({ quote: "budget's £900 - firm" })))).toContainEqual(["budget", "loose_quote"]);
  });

  it("a reply that contradicts a confirmed point", async () => {
    const items = await review("A website. Budget is £900.", answer({ quote: "£900" }, { text: "Budget £1,400", quote: "£1,400", from: "reply" }), "Our budget is £1,400.");
    expect(items.find((i) => i.origin === "reply")!.check).toMatchObject({ kind: "contradiction" });
  });

  it("stays quiet on a point both readings agree on, and in the rule-based review", async () => {
    expect(flagged(await review("A website. Budget is £900.", answer({ quote: "£900" })))).toEqual([]);
    const rules = await analyze({ text: "A modern website, maybe with a blog." }, { provider: null });
    expect(flagged(rules.items)).toEqual([]);
  });

  it("“The label is right” settles a flag, and survives a new analysis with the same reason", async () => {
    const text = "A website. Budget is £900.";
    const items = await review(text, answer({ label: "unclear", quote: "£900" }));
    expect(computeReadiness(items, "website").toCheck).toBe(1);
    const done = items.map((i) => (i.check ? { ...i, checkDone: true } : i));
    expect(done.some(needsCheck)).toBe(false);
    expect(carryOver({ previous: done, next: items, deleted: [], type: "website", request: text }).some(needsCheck)).toBe(false);
  });
});

describe("the live section of the eval report", () => {
  const fixtures = loadFixtures();
  const rules = async (id: string) => runFixture(fixtures.find((f) => f.id === id)!, null);

  it("says plainly that nothing was measured when there are no recordings", () => {
    expect(liveReport([], []).join("\n")).toContain("Not measured yet");
  });

  it("scores recordings and reports cost, time and flags", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "live-"));
    const id = "02-mobile-app";
    writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ kind: "live", provider: "gemini", model: "gemini-3.5-flash-lite", date: "2026-12-25", inputHash: "x", ms: 2100, attempts: 1, usage: { inputTokens: 1_000_000, outputTokens: 0 }, output: recordedOutput(id) }));
    const md = liveReport([await loadLive(dir, fixtures)], [await rules(id)]).join("\n");
    expect(md).toContain("Recorded 2026-12-25. 1 requests");
    expect(md).toContain("median 2.1 s");
    expect(md).toContain("$0.30000 on average");
    expect(md).toContain("| **missing** |");
    expect(md).toContain("“Check this” flags");
  });

  it("compares models only on the requests that all of them reviewed", async () => {
    const ids = ["02-mobile-app", "47-gym-app"];
    const reviews = await Promise.all(ids.map((id) => rules(id)));
    const save = (model: string, runs: typeof reviews) => {
      const dir = mkdtempSync(path.join(tmpdir(), "served-"));
      for (const { fixture, result } of runs) {
        const served = { kind: "served", model, at: "2026-12-26T12:00:00Z", text: fixture.text, usage: { inputTokens: 1_000_000, outputTokens: 0 }, result: { ...result, meta: { ...result.meta, mode: "full", ms: 2000 } } };
        writeFileSync(path.join(dir, `${fixture.id}.json`), JSON.stringify(served));
      }
      return loadServed(dir, fixtures);
    };
    const md = servedReport([save("gemini-3.5-flash-lite", reviews), save("gemini-3.8-flash", reviews.slice(1))], reviews).join("\n");
    expect(md).toContain("| Measure | Rules only (1) | gemini-3.5-flash-lite (1) | gemini-3.8-flash (1) |");
    expect(md).toContain("| Cost per review at the paid rate | $0 | $0.3000 | $1.5000 |");
  });

  it("refuses a rule-based review in the served folder", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "served-"));
    const { fixture, result } = await rules("02-mobile-app");
    writeFileSync(path.join(dir, `${fixture.id}.json`), JSON.stringify({ kind: "served", model: "m", at: "2026-12-26T12:00:00Z", text: fixture.text, result }));
    expect(() => loadServed(dir, fixtures)).toThrow("not a served AI review");
  });

  it("refuses a hand-written answer in the live folder", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "live-"));
    writeFileSync(path.join(dir, "02-mobile-app.json"), JSON.stringify({ _provenance: "hand-written", ...recordedOutput("02-mobile-app") }));
    await expect(loadLive(dir, fixtures)).rejects.toThrow("not a live recording");
  });
});
