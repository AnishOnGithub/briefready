import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProviderError } from "@/lib/ai/types";
import { recordAll } from "@/scripts/record";
import { fakeProvider, recordedOutput } from "../helpers/ai";

const good = recordedOutput("01-website-vague");
const fixtures = ["a", "b", "c"].map((id) => ({ id, text: `We need a website for ${id}.` }));
let dir: string;
let clock: number;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "rec-"));
  clock = 0;
});
afterEach(() => rmSync(dir, { recursive: true }));
const time = { now: () => clock, sleep: async (ms: number) => void (clock += ms) };
const run = (provider: ReturnType<typeof fakeProvider>) => recordAll({ provider, fixtures, dir, rpm: 6, ...time });

describe("eval --record", () => {
  it("spaces requests out and stores provider, model and date with each answer", async () => {
    const out = await run(fakeProvider(good));
    expect(out).toMatchObject({ saved: 3, remaining: 0 });
    expect(clock).toBe(20_000); // three requests, ten seconds apart
    const folder = path.join(dir, "gemini-fake-model");
    expect(readdirSync(folder)).toEqual(["a.json", "b.json", "c.json"]);
    expect(JSON.parse(readFileSync(path.join(folder, "a.json"), "utf8"))).toMatchObject({ kind: "live", provider: "gemini", model: "fake-model", date: "1970-01-01", output: good });
  });

  it("stops when the daily quota is gone, and resumes where it stopped", async () => {
    const daily = new ProviderError("rate_limited", undefined, { retryable: false });
    const first = await run(fakeProvider(good, daily));
    expect(first).toMatchObject({ saved: 1, remaining: 2, stopped: expect.stringMatching(/quota/) });
    const again = fakeProvider(good);
    expect(await run(again)).toMatchObject({ saved: 2, skipped: 1, remaining: 0 });
    expect(again.calls).toHaveLength(2);
  });

  it("waits as long as the provider asks when the wait is longer than one review allows", async () => {
    const out = await run(fakeProvider(new ProviderError("rate_limited", undefined, { retryAfterMs: 50_000 }), good));
    expect(out).toMatchObject({ saved: 3, failed: [] });
    expect(clock).toBeGreaterThanOrEqual(50_000);
  });
});
