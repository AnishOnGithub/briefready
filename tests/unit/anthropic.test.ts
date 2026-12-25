import { afterEach, describe, expect, it, vi } from "vitest";
import { callModel, ModelUnavailableError } from "@/lib/ai/call";
import { anthropicProvider } from "@/lib/ai/anthropic";
import { runRules } from "@/lib/rules";
import { recordedOutput } from "../helpers/ai";

const parse = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const Real = (await importOriginal<typeof import("@anthropic-ai/sdk")>()).default;
  class Fake {
    beta = { messages: { parse } };
  }
  for (const k of ["APIError", "APIConnectionError", "APIConnectionTimeoutError"] as const) Object.defineProperty(Fake, k, { value: Real[k] });
  return { default: Fake };
});
const Sdk = (await vi.importActual<typeof import("@anthropic-ai/sdk")>("@anthropic-ai/sdk")).default;

const good = recordedOutput("01-website-vague");
const ok = (parsed_output: unknown, stop_reason = "end_turn") => ({ parsed_output, stop_reason, usage: { input_tokens: 10, output_tokens: 5 } });
const text = "We need a website.";
const rules = runRules(text);
const sleepFn = vi.fn(async () => {});
const call = () => callModel(anthropicProvider({ apiKey: "k", model: "test-model" }), { text, rulesType: rules.projectType, vague: rules.vague }, { sleepFn });
const failure = () => call().then(() => null, (e: ModelUnavailableError) => [e.code, e.attempts]);

afterEach(() => {
  parse.mockReset();
  sleepFn.mockClear();
});

describe("Anthropic adapter", () => {
  it("sends the request as data with structured output, and returns the checked answer", async () => {
    parse.mockResolvedValueOnce(ok(good));
    expect(await call()).toMatchObject({ output: good, model: "test-model", usage: { inputTokens: 10, outputTokens: 5 } });
    const params = parse.mock.calls[0][0];
    expect(params.messages[0].content).toContain("<client_request>");
    expect(params.output_config.format).toBeDefined();
    expect(params.temperature).toBeUndefined();
  });

  it("repairs an unreadable answer once", async () => {
    parse.mockRejectedValueOnce(new SyntaxError("Unexpected token")).mockResolvedValueOnce(ok(good));
    expect((await call()).attempts).toBe(2);
  });

  it("429 waits as long as asked, then succeeds", async () => {
    parse.mockRejectedValueOnce(new Sdk.RateLimitError(429, { type: "error" }, "slow down", new Headers({ "retry-after": "3" }))).mockResolvedValueOnce(ok(good));
    expect((await call()).attempts).toBe(2);
    expect(sleepFn.mock.calls).toEqual([[3000]]);
  });

  it("maps failures to codes, retrying only what can recover", async () => {
    parse.mockRejectedValue(new Sdk.APIConnectionTimeoutError());
    expect(await failure()).toEqual(["timeout", 2]);
    parse.mockRejectedValue(new Sdk.InternalServerError(529, { type: "error" }, "overloaded", new Headers()));
    expect(await failure()).toEqual(["upstream_error", 2]);
    parse.mockRejectedValue(new Sdk.AuthenticationError(401, { type: "error" }, "bad key", new Headers()));
    expect(await failure()).toEqual(["auth_error", 1]);
    parse.mockResolvedValue(ok(null, "refusal"));
    expect(await failure()).toEqual(["refused", 1]);
  });
});
