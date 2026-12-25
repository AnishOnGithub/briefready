import { ModelOutputSchema } from "../schemas";
import { ProviderError, type Provider, type ProviderReply, type ProviderRequest } from "./types";

/** Anthropic's Claude API through its SDK, loaded only when this provider is chosen. */
export function anthropicProvider({ apiKey, model }: { apiKey: string; model: string }): Provider {
  return {
    name: "anthropic",
    model,
    async generate(req: ProviderRequest): Promise<ProviderReply> {
      const [{ default: Anthropic }, { betaZodOutputFormat }] = await Promise.all([import("@anthropic-ai/sdk"), import("@anthropic-ai/sdk/helpers/beta/zod")]);
      const client = new Anthropic({ apiKey, maxRetries: 0 });
      try {
        const res = await client.beta.messages.parse(
          {
            model,
            max_tokens: 16000,
            system: req.system,
            messages: [{ role: "user", content: req.user }],
            // Low effort keeps latency inside the time budget; the strict prompt and the
            // quote check carry accuracy. (Sampling temperature is not accepted by current models.)
            output_config: { effort: "low", format: betaZodOutputFormat(ModelOutputSchema) },
            // If the model declines for policy reasons, let the API retry on its default fallback model.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          },
          { timeout: req.timeoutMs, maxRetries: 0 },
        );
        if (res.stop_reason === "refusal") throw new ProviderError("refused");
        if (res.stop_reason === "max_tokens") throw new ProviderError("invalid_output", "The answer was cut off. Use fewer words.");
        const u = res.usage;
        return { json: res.parsed_output, usage: u && { inputTokens: u.input_tokens, outputTokens: u.output_tokens } };
      } catch (err) {
        if (err instanceof ProviderError) throw err;
        if (err instanceof Anthropic.APIConnectionTimeoutError) throw new ProviderError("timeout");
        if (err instanceof Anthropic.APIConnectionError) throw new ProviderError("network_error");
        if (err instanceof Anthropic.APIError) {
          const status = Number(err.status ?? 0);
          if (status === 429) {
            const after = Number(err.headers?.get("retry-after"));
            throw new ProviderError("rate_limited", "rate_limited", { status, retryAfterMs: after > 0 ? after * 1000 : undefined });
          }
          throw new ProviderError(status === 401 || status === 403 ? "auth_error" : status >= 500 ? "upstream_error" : "bad_request", undefined, { status });
        }
        // Anything else is thrown while the SDK parses the answer (a JSON or schema error).
        throw new ProviderError("invalid_output", "The answer was not valid JSON for the schema.");
      }
    },
  };
}
