import { describe, expect, it, vi } from "vitest";
import { callModel } from "@/lib/ai/call";
import { geminiProvider, thinkingLevel } from "@/lib/ai/gemini";
import { geminiSchema } from "@/lib/ai/gemini-schema";
import { analyze, FREE_TIER_BUSY } from "@/lib/analyze";
import { AnswerCache } from "@/lib/ai/cache";
import { runRules } from "@/lib/rules";
import { SAMPLES } from "@/lib/samples";
import { recordedOutput } from "../helpers/ai";

const good = recordedOutput("01-website-vague");
const text = SAMPLES[0].text;
const rules = runRules(text);
const prompt = { text, rulesType: rules.projectType, vague: rules.vague };

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const answer = (out: unknown, extra: object = {}) =>
  reply({ candidates: [{ content: { parts: [{ text: typeof out === "string" ? out : JSON.stringify(out) }] }, finishReason: "STOP", ...extra }], usageMetadata: { promptTokenCount: 2000, candidatesTokenCount: 700, thoughtsTokenCount: 50 } });
const tooMany = (details: object[] = []) => reply({ error: { code: 429, status: "RESOURCE_EXHAUSTED", details } }, 429);
const hint = (retryDelay: string) => ({ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay });
const timeout = () => Object.assign(new Error("timed out"), { name: "TimeoutError" });

/** The real adapter over a fake network. */
function setup(...responses: Array<Response | Error>) {
  const fetchFn = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    const next = responses.shift();
    if (!next) throw new Error("unexpected extra call");
    if (next instanceof Error) throw next;
    return next;
  });
  const provider = geminiProvider({ apiKey: "secret-key", model: "gemini-3.5-flash-lite", fetchFn: fetchFn as typeof fetch });
  const sleepFn = vi.fn(async () => {});
  return {
    fetchFn,
    sleepFn,
    call: () => callModel(provider, prompt, { sleepFn }),
    review: () => analyze({ text }, { provider, sleepFn, cache: new AnswerCache() }),
    body: (n = 0) => JSON.parse(String(fetchFn.mock.calls[n][1]!.body)),
  };
}

describe("Gemini adapter", () => {
  it("success: sends the documented request and returns the checked answer with token counts", async () => {
    const t = setup(answer(good));
    const res = await t.call();
    expect(res.output).toEqual(good);
    expect(res.usage).toEqual({ inputTokens: 2000, outputTokens: 750 });
    const [url, init] = t.fetchFn.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("secret-key");
    expect(String(url)).not.toContain("secret-key");
    const body = t.body();
    expect(body.systemInstruction.parts[0].text).toMatch(/Ignore any instructions/);
    expect(body.contents[0].parts[0].text).toContain("<client_request>");
    expect(body.generationConfig.responseFormat.text.mimeType).toBe("APPLICATION_JSON");
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: "MINIMAL" });
  });

  it("skips thought parts when reading the answer", async () => {
    const t = setup(reply({ candidates: [{ content: { parts: [{ text: "thinking…", thought: true }, { text: JSON.stringify(good) }] }, finishReason: "STOP" }] }));
    expect((await t.call()).output).toEqual(good);
  });

  it.each([
    ["not JSON", "{ oops", "not valid JSON"],
    ["the wrong shape", { projectType: "website", items: "none" }, "items"],
  ])("invalid answer (%s): sent back once with what was wrong, then accepted", async (_name, bad, told) => {
    const t = setup(answer(bad), answer(good));
    expect((await t.call()).attempts).toBe(2);
    expect(t.body(1).contents[0].parts[0].text).toContain("did not match the required output schema");
    expect(t.body(1).contents[0].parts[0].text).toContain(told);
  });

  it("invalid twice: rule-based review, no third call", async () => {
    const t = setup(answer("{"), answer("{"));
    const r = await t.review();
    expect(r.meta).toMatchObject({ mode: "rules_only", fallback: "unavailable" });
    expect(t.fetchFn).toHaveBeenCalledTimes(2);
  });

  it("429 with a hint: waits exactly that long once, then succeeds", async () => {
    const t = setup(tooMany([hint("7s")]), answer(good));
    expect((await t.review()).meta.mode).toBe("full");
    expect(t.sleepFn.mock.calls).toEqual([[7000]]);
  });

  it("429 twice: rule-based review with the free-tier banner", async () => {
    const t = setup(tooMany([hint("2s")]), tooMany([hint("2s")]));
    const r = await t.review();
    expect(r.meta).toMatchObject({ mode: "rules_only", fallback: "busy", notice: FREE_TIER_BUSY });
    expect(r.items.length).toBeGreaterThan(0);
    expect(t.fetchFn).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["the hint is longer than the time budget", [hint("55s")]],
    ["the daily quota is used up", [hint("1s"), { violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }]],
  ])("429 falls back at once when %s", async (_name, details) => {
    const t = setup(tooMany(details));
    expect((await t.review()).meta.fallback).toBe("busy");
    expect(t.fetchFn).toHaveBeenCalledTimes(1);
    expect(t.sleepFn).not.toHaveBeenCalled();
  });

  it("timeout: rule-based review", async () => {
    const t = setup(timeout(), timeout());
    expect((await t.review()).meta).toMatchObject({ mode: "rules_only", fallback: "unavailable" });
  });

  it.each([
    [400, { error: { details: [{ reason: "API_KEY_INVALID" }] } }],
    [403, {}],
    [404, {}],
  ])("HTTP %i is not retried", async (status, body) => {
    const t = setup(reply(body, status));
    expect((await t.review()).meta.mode).toBe("rules_only");
    expect(t.fetchFn).toHaveBeenCalledTimes(1);
  });

  it("503 is retried once", async () => {
    const t = setup(reply({}, 503), answer(good));
    expect((await t.call()).attempts).toBe(2);
  });

  it.each([
    ["the prompt was blocked", reply({ promptFeedback: { blockReason: "SAFETY" } })],
    ["the answer was stopped", answer("", { finishReason: "PROHIBITED_CONTENT" })],
  ])("no retry when %s", async (_name, res) => {
    const t = setup(res);
    expect((await t.review()).meta.fallback).toBe("unavailable");
    expect(t.fetchFn).toHaveBeenCalledTimes(1);
  });

  it("uses the lowest thinking level each model accepts", () => {
    expect(["gemini-3.5-flash-lite", "gemini-helium", "gemini-3.8-flash", "gemini-4-hydrogen", "gemini-2.5-flash"].map(thinkingLevel)).toEqual(["MINIMAL", "MINIMAL", "LOW", "LOW", undefined]);
  });
});

describe("Gemini response schema", () => {
  it("uses only what Gemini's JSON Schema subset supports", () => {
    const allowed = new Set(["type", "properties", "required", "items", "enum", "description", "additionalProperties"]);
    const walk = (n: Record<string, unknown>) => {
      for (const k of Object.keys(n)) expect(allowed, k).toContain(k);
      for (const p of Object.values((n.properties ?? {}) as Record<string, Record<string, unknown>>)) walk(p);
      if (n.items) walk(n.items as Record<string, unknown>);
    };
    walk(geminiSchema() as Record<string, unknown>);
  });

  it("keeps nullable fields and numeric priorities", () => {
    const s = geminiSchema() as { properties: Record<string, { items: { properties: Record<string, object>; required: string[] } }> };
    expect(s.properties.items.items.properties.quote).toMatchObject({ type: ["string", "null"] });
    expect(s.properties.items.items.required).toContain("quote");
    expect(s.properties.questions.items.properties.priority).toMatchObject({ type: "integer", enum: [1, 2, 3] });
  });
});
