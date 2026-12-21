import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { SAMPLES } from "@/lib/samples";

const NOW = () => Date.parse("2026-12-21T12:00:00Z");
const reply = "Launch by 14 February 2027. Our budget is £2,500.";

describe("client reply without the model (demo / rules)", () => {
  it("keeps the sample's analysis and adds the reply's stated facts, quoted from the reply", async () => {
    const r = await analyze({ text: SAMPLES[0].text, reply }, { aiConfigured: false, now: NOW });
    expect(r.meta.model).toBe("pre-computed");
    const fromReply = r.items.filter((i) => i.origin === "reply");
    expect(fromReply.map((i) => [i.label, i.checklistField])).toEqual([
      ["confirmed", "deadline"],
      ["confirmed", "budget"],
    ]);
    for (const i of fromReply) expect(reply.slice(i.span!.start, i.span!.end)).toBe(i.quote);
  });

  it("drops the points the reply answers: Budget is no longer Missing, 'quickly' no longer Unclear", async () => {
    const before = await analyze({ text: SAMPLES[0].text }, { aiConfigured: false, now: NOW });
    const after = await analyze({ text: SAMPLES[0].text, reply }, { aiConfigured: false, now: NOW });
    const open = (r: typeof before, field: string) => r.items.filter((i) => i.checklistField === field && i.label !== "confirmed" && i.origin !== "reply");
    expect(open(before, "budget").length).toBeGreaterThan(0);
    expect(open(before, "deadline").length).toBeGreaterThan(0);
    expect(open(after, "budget")).toEqual([]);
    expect(open(after, "deadline")).toEqual([]);
    expect(after.summary).toContain("14 February 2027");
  });

  it("an approximate amount in the reply is Unclear, and only removes the Missing point", async () => {
    const r = await analyze({ text: SAMPLES[0].text, reply: "Roughly £3k I think." }, { aiConfigured: false, now: NOW });
    const budget = r.items.filter((i) => i.checklistField === "budget");
    expect(budget.map((i) => [i.label, i.origin])).toEqual([["unclear", "reply"]]);
  });

  it("rules-only text gets reply facts too", async () => {
    const r = await analyze({ text: "We need a website for our dental practice.", reply }, { aiConfigured: false, now: NOW });
    expect(r.items.some((i) => i.origin === "reply" && i.label === "confirmed" && i.category === "timeline")).toBe(true);
  });
});
