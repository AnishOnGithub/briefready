import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { getModelName } from "./config";
import { buildRetryPrompt, buildUserPrompt, SYSTEM_PROMPT, type PromptInput } from "./prompt";
import { ModelOutputSchema } from "./schemas";
import type { ModelOutput } from "./types";

/** Why the model call ended up unusable. Logged as a code; never includes request text. */
export type ModelFailureCode =
  | "timeout"
  | "rate_limited"
  | "upstream_error"
  | "invalid_output"
  | "refused"
  | "auth_error"
  | "bad_request"
  | "network_error";

export class ModelUnavailableError extends Error {
  constructor(
    public code: ModelFailureCode,
    public attempts: number,
  ) {
    super(`Model unavailable: ${code}`);
    this.name = "ModelUnavailableError";
  }
}

export const PER_ATTEMPT_TIMEOUT_MS = 35_000;
/** Total server budget for the model, so the browser's 45 s timeout is never hit first. */
export const TOTAL_BUDGET_MS = 40_000;
const BACKOFF_MS = 1_200;
const MIN_RETRY_WINDOW_MS = 6_000;

class InvalidOutputError extends Error {}

/** The part of the SDK we use, so tests can pass a mock. */
export type ParseFn = (
  params: Record<string, unknown>,
  options: { timeout: number; maxRetries: number; signal?: AbortSignal },
) => Promise<{ parsed_output: unknown; stop_reason: string | null }>;

let cachedClient: Anthropic | null = null;
function defaultParse(): ParseFn {
  cachedClient ??= new Anthropic({ maxRetries: 0 });
  const client = cachedClient;
  return (params, options) =>
    client.beta.messages.parse(params as unknown as Parameters<typeof client.beta.messages.parse>[0], options) as unknown as Promise<{
      parsed_output: unknown;
      stop_reason: string | null;
    }>;
}

function classify(err: unknown): { code: ModelFailureCode; retryable: boolean } {
  if (err instanceof InvalidOutputError) return { code: "invalid_output", retryable: true };
  if (err instanceof Anthropic.APIConnectionTimeoutError) return { code: "timeout", retryable: true };
  if (err instanceof Anthropic.RateLimitError) return { code: "rate_limited", retryable: true };
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError)
    return { code: "auth_error", retryable: false };
  if (err instanceof Anthropic.BadRequestError || err instanceof Anthropic.NotFoundError)
    return { code: "bad_request", retryable: false };
  if (err instanceof Anthropic.InternalServerError) return { code: "upstream_error", retryable: true }; // 5xx incl. 529
  if (err instanceof Anthropic.APIConnectionError) return { code: "network_error", retryable: true };
  if (err instanceof Anthropic.APIError) {
    const status = (err as { status?: number }).status ?? 0;
    return { code: status >= 500 ? "upstream_error" : "bad_request", retryable: status >= 500 };
  }
  if (err instanceof Error && (err.name === "AbortError" || /timed? ?out/i.test(err.message))) return { code: "timeout", retryable: true };
  // Anything else thrown while parsing the reply (e.g. a JSON or Zod error from the SDK helper).
  return { code: "invalid_output", retryable: true };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface ModelCallResult {
  output: ModelOutput;
  model: string;
  attempts: number;
}

/**
 * Call the model once, and retry ONCE with backoff on 429 / 5xx / timeout / invalid output.
 * On invalid output the validation error is sent back to the model in the retry.
 */
export async function callModel(
  input: PromptInput,
  opts: { parse?: ParseFn; now?: () => number; budgetMs?: number; sleepFn?: (ms: number) => Promise<void> } = {},
): Promise<ModelCallResult> {
  const parse = opts.parse ?? defaultParse();
  const now = opts.now ?? Date.now;
  const wait = opts.sleepFn ?? sleep;
  const started = now();
  const deadline = started + (opts.budgetMs ?? TOTAL_BUDGET_MS);
  const model = getModelName();
  const userPrompt = buildUserPrompt(input);

  let retryNote: string | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const remaining = deadline - now();
    const timeout = Math.min(PER_ATTEMPT_TIMEOUT_MS, remaining);
    try {
      const messages: Array<{ role: "user"; content: string }> = [{ role: "user", content: userPrompt }];
      if (retryNote) messages[0] = { role: "user", content: `${userPrompt}\n\n${retryNote}` };
      const res = await parse(
        {
          model,
          max_tokens: 16000,
          system: SYSTEM_PROMPT,
          messages,
          // Low effort keeps latency inside the time budget; the strict prompt and the
          // quote check carry accuracy. (Sampling temperature is not accepted by current models.)
          output_config: { effort: "low", format: betaZodOutputFormat(ModelOutputSchema) },
          // If the model declines for policy reasons, let the API retry on its default fallback model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { timeout, maxRetries: 0 },
      );
      if (res.stop_reason === "refusal") throw new ModelUnavailableError("refused", attempt);
      if (res.stop_reason === "max_tokens") throw new InvalidOutputError("Output was cut off (max_tokens).");
      const checked = ModelOutputSchema.safeParse(res.parsed_output);
      if (!checked.success) {
        throw new InvalidOutputError(
          checked.error.issues
            .slice(0, 5)
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ") || "Output was empty or not valid JSON.",
        );
      }
      return { output: checked.data, model, attempts: attempt };
    } catch (err) {
      if (err instanceof ModelUnavailableError) throw err;
      const { code, retryable } = classify(err);
      const timeLeft = deadline - now() - BACKOFF_MS;
      if (attempt === 2 || !retryable || timeLeft < MIN_RETRY_WINDOW_MS) throw new ModelUnavailableError(code, attempt);
      retryNote = code === "invalid_output" ? buildRetryPrompt((err as Error).message) : null;
      await wait(code === "rate_limited" ? BACKOFF_MS * 2 : BACKOFF_MS);
    }
  }
  throw new ModelUnavailableError("upstream_error", 2);
}
