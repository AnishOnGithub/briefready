import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => {} }));

beforeEach(() => {
  for (const k of ["AI_PROVIDER", "GEMINI_API_KEY", "GEMINI_MODEL", "GEMINI_PAID_TIER"]) vi.stubEnv(k, "");
});
afterEach(() => vi.unstubAllEnvs());

const get = async (country?: string) => {
  const { GET } = await import("@/app/api/health/route");
  return (await GET(new Request("http://localhost/api/health", { headers: country ? { "x-vercel-ip-country": country } : {} }))).json();
};

describe("GET /api/health", () => {
  it("reports the provider and model, never the key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "secret");
    expect(await get("IN")).toEqual({ ok: true, aiConfigured: true, provider: "gemini", model: "gemini-3.5-flash-lite" });
  });

  it("without a key: rule-based only", async () => {
    expect(await get()).toEqual({ ok: true, aiConfigured: false, provider: "gemini", model: null });
  });

  it("says when AI is not offered in the visitor's country", async () => {
    vi.stubEnv("GEMINI_API_KEY", "secret");
    expect(await get("DE")).toMatchObject({ aiConfigured: true, unavailable: "region" });
    vi.stubEnv("GEMINI_PAID_TIER", "true");
    expect(await get("DE")).toEqual({ ok: true, aiConfigured: true, provider: "gemini", model: "gemini-3.5-flash-lite", tier: "paid" });
  });
});
