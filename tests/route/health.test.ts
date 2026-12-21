import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => {} }));

afterEach(() => vi.unstubAllEnvs());

describe("GET /api/health", () => {
  it("reports AI configured and the model", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubEnv("ANTHROPIC_MODEL", "");
    const { GET } = await import("@/app/api/health/route");
    expect(await (await GET()).json()).toEqual({ ok: true, aiConfigured: true, model: "claude-sonnet-5-5" });
  });

  it("reports demo mode when no key is set, without leaking anything", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const { GET } = await import("@/app/api/health/route");
    expect(await (await GET()).json()).toEqual({ ok: true, aiConfigured: false, model: null });
  });
});
