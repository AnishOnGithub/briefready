import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnswerCache, CACHE_TTL_MS } from "@/lib/ai/cache";
import { aiAccess, getProvider } from "@/lib/ai/provider";
import { analyze } from "@/lib/analyze";
import { fakeProvider, recordedOutput } from "../helpers/ai";

beforeEach(() => {
  for (const k of ["AI_PROVIDER", "GEMINI_API_KEY", "GEMINI_MODEL", "GEMINI_PAID_TIER", "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"]) vi.stubEnv(k, "");
});
afterEach(() => vi.unstubAllEnvs());

describe("choosing the provider", () => {
  it("defaults to Gemini and its default model", () => {
    vi.stubEnv("GEMINI_API_KEY", "k");
    expect(getProvider()).toMatchObject({ name: "gemini", model: "gemini-3.5-flash-lite" });
  });

  it("switches with AI_PROVIDER, and each provider needs its own key", () => {
    vi.stubEnv("AI_PROVIDER", "Anthropic");
    vi.stubEnv("GEMINI_API_KEY", "k");
    expect(getProvider()).toBeNull();
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    expect(getProvider()).toMatchObject({ name: "anthropic" });
  });

  it("an unknown AI_PROVIDER stays rule-based instead of guessing", () => {
    vi.stubEnv("AI_PROVIDER", "groq");
    vi.stubEnv("GEMINI_API_KEY", "k");
    expect(aiAccess()).toEqual({ provider: null, reason: "not_configured" });
  });
});

describe("Google's regional rule", () => {
  beforeEach(() => vi.stubEnv("GEMINI_API_KEY", "k"));

  it.each(["DE", "gb", "CH", "NO", "RE"])("free tier: %s gets the rule-based review", (c) => {
    expect(aiAccess(c)).toEqual({ provider: null, reason: "region" });
  });
  it.each(["IN", "US", "TR", null, undefined])("free tier: %s may use AI", (c) => {
    expect(aiAccess(c).provider).not.toBeNull();
  });
  it("the paid tier lifts it", () => {
    vi.stubEnv("GEMINI_PAID_TIER", "true");
    expect(aiAccess("DE").provider).not.toBeNull();
  });
  it("does not apply to the other provider", () => {
    vi.stubEnv("AI_PROVIDER", "anthropic");
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    expect(aiAccess("DE").provider).not.toBeNull();
  });
  it("sends nothing over the network and says why", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const r = await analyze({ text: "We need a website." }, { country: "FR" });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(r.meta).toMatchObject({ mode: "rules_only", fallback: "region" });
    fetchSpy.mockRestore();
  });
});

describe("answer cache", () => {
  const good = recordedOutput("01-website-vague");

  it("the same text again does not spend another request; other text does", async () => {
    const provider = fakeProvider(good);
    const cache = new AnswerCache();
    const a = await analyze({ text: "We need a website." }, { provider, cache });
    const b = await analyze({ text: "We need a website.", redact: true }, { provider, cache });
    expect(provider.calls).toHaveLength(1);
    expect(b.items).toEqual(a.items);
    expect(b.meta.redacted).toBeUndefined();
    await analyze({ text: "We need a website!" }, { provider, cache });
    expect(provider.calls).toHaveLength(2);
  });

  it("forgets after ten minutes", () => {
    const cache = new AnswerCache();
    cache.set("k", good, 0);
    expect(cache.get("k", CACHE_TTL_MS - 1)).toBeDefined();
    expect(cache.get("k", CACHE_TTL_MS)).toBeUndefined();
  });
});
