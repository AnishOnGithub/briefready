import { geminiSchema } from "./gemini-schema";
import { ProviderError, type Provider, type ProviderReply, type ProviderRequest } from "./types";

/**
 * Google Gemini over REST (generateContent), with plain fetch and no SDK.
 * Field names follow Google's published API definition:
 * https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta
 */
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_OUTPUT_TOKENS = 16_000;

/**
 * Keep thinking low: the answer is an extraction task with a time budget, and thinking is billed as
 * output. Models differ in the lowest level they accept, and Gemini 2.x has no levels at all.
 */
export function thinkingLevel(model: string): "MINIMAL" | "LOW" | undefined {
  if (/^gemini-[12]\b/.test(model)) return undefined;
  return /^gemini-(helium|3\.5-flash|3\.6-flash)/.test(model) ? "MINIMAL" : "LOW";
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; finishReason?: string }>;
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
}
interface GeminiError {
  error?: { status?: string; details?: Array<Record<string, unknown>> };
}

const seconds = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? Number(v.trim().replace(/s$/i, "")) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.ceil(n * 1000) : undefined;
};

/** Turn an HTTP error into a code. Only the status and codes are kept, never the message text. */
export function geminiHttpError(status: number, headers: Headers, body: GeminiError | null): ProviderError {
  const details = body?.error?.details ?? [];
  const text = JSON.stringify(details);
  if (status === 429) {
    const hint = details.map((d) => seconds(d.retryDelay)).find((n) => n !== undefined) ?? seconds(headers.get("retry-after") ?? undefined);
    // A used-up daily quota does not come back within seconds, whatever the hint says.
    const daily = /PerDay/i.test(text);
    return new ProviderError("rate_limited", "rate_limited", { status, retryAfterMs: hint, retryable: !daily });
  }
  if (status === 401 || status === 402 || status === 403 || /API_KEY_INVALID/.test(text)) return new ProviderError("auth_error", "auth_error", { status });
  if (status === 408) return new ProviderError("timeout", "timeout", { status });
  if (status >= 500) return new ProviderError("upstream_error", "upstream_error", { status });
  return new ProviderError("bad_request", "bad_request", { status });
}

export function geminiProvider({ apiKey, model, fetchFn }: { apiKey: string; model: string; fetchFn?: typeof fetch }): Provider {
  return {
    name: "gemini",
    model,
    async generate(req: ProviderRequest): Promise<ProviderReply> {
      const level = thinkingLevel(model);
      let res: Response;
      let body: unknown;
      try {
        res = await (fetchFn ?? fetch)(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: req.system }] },
            contents: [{ role: "user", parts: [{ text: req.user }] }],
            generationConfig: {
              maxOutputTokens: MAX_OUTPUT_TOKENS,
              responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: geminiSchema() } },
              ...(level ? { thinkingConfig: { thinkingLevel: level } } : {}),
            },
          }),
          signal: AbortSignal.timeout(req.timeoutMs),
        });
        body = await res.json().catch((e: unknown) => {
          if (isTimeout(e)) throw e;
          return null;
        });
      } catch (e) {
        throw new ProviderError(isTimeout(e) ? "timeout" : "network_error");
      }
      if (!res.ok) throw geminiHttpError(res.status, res.headers, body as GeminiError | null);

      const reply = (body ?? {}) as GeminiResponse;
      const candidate = reply.candidates?.[0];
      const finish = candidate?.finishReason;
      if (reply.promptFeedback?.blockReason || /^(SAFETY|RECITATION|BLOCKLIST|PROHIBITED_CONTENT|SPII|LANGUAGE)$/.test(finish ?? "")) throw new ProviderError("refused");
      if (finish === "MAX_TOKENS") throw new ProviderError("invalid_output", "The answer was cut off. Use fewer words.");

      const answer = (candidate?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
      const u = reply.usageMetadata;
      try {
        return {
          json: JSON.parse(answer),
          usage: u && { inputTokens: u.promptTokenCount ?? 0, outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) },
        };
      } catch {
        throw new ProviderError("invalid_output", "The answer was not valid JSON.");
      }
    },
  };
}

const isTimeout = (e: unknown) => e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
