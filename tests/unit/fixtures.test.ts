import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getChecklist } from "@/lib/checklists";
import { extractMoney } from "@/lib/money";
import { findQuoteSpans } from "@/lib/quote-check";
import { redact } from "@/lib/redact";
import { loadFixtures, loadThreads } from "@/scripts/fixtures";
import { recordedOutput } from "../helpers/ai";

const fixtures = loadFixtures();
const threads = loadThreads();

describe("test data", () => {
  it("has enough of both kinds, with unique ids", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(40);
    expect(threads.length).toBeGreaterThanOrEqual(12);
    expect(new Set([...fixtures, ...threads].map((f) => f.id)).size).toBe(fixtures.length + threads.length);
  });

  it.each(fixtures.map((f) => [f.id, f] as const))("%s: every topic is labelled or left out on purpose, every quote is in the text", (_id, f) => {
    const keys = getChecklist(f.projectType).map((x) => x.key);
    expect([...f.expected.map((e) => e.fieldKey), ...(f.notScored ?? [])].sort()).toEqual([...keys].sort());
    for (const q of [...f.expected.map((e) => e.quote), ...f.features.map((x) => x.quote)]) if (q) expect(f.text).toContain(q);
    for (const e of f.expected) if (e.label !== "missing" && !["features", "core_features"].includes(e.fieldKey)) expect(e.quote, e.fieldKey).toBeTruthy();
  });

  it("real messages contain no email address or phone number", () => {
    for (const f of [...fixtures, ...threads].filter((x) => x.source === "real-anonymised")) expect(redact(f.text)).toMatchObject({ emails: 0, phones: 0 });
  });

  it.each(threads.map((t) => [t.id, t] as const))("%s: changes come from the client, after the agreement", (_id, t) => {
    const { authors, agreeAfter, changes } = t.expected;
    for (const c of changes) {
      expect(authors[c.message]).toBe("client");
      expect(c.message).toBeGreaterThanOrEqual(agreeAfter);
      expect(t.text).toContain(c.quote);
    }
  });

  it("hand-written answers fit the schema and quote the request, except the ones that are bad on purpose", () => {
    const ids = readdirSync("tests/fixtures/recorded").map((f) => f.replace(".json", ""));
    expect(ids).toHaveLength(17);
    for (const id of ids) {
      const text = redact(fixtures.find((f) => f.id === id)!.text).text;
      const bad = recordedOutput(id).items.filter((i) => i.quote && findQuoteSpans(text, i.quote).length === 0);
      if (!["13-hallucination-trap", "47-gym-app"].includes(id)) expect(bad.map((i) => i.quote), id).toEqual([]);
    }
  });

  it("labelled budgets agree with what the parser makes of the labelled quote", () => {
    // Guards against typing mistakes in the labels, not against the parser.
    for (const f of fixtures) {
      const b = f.expected.find((e) => e.budget);
      if (!b || !extractMoney(b.quote!)[0]) continue;
      expect(extractMoney(b.quote!)[0].max, f.id).toBe(b.budget!.max);
    }
  });
});
