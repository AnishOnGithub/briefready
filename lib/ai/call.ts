import { buildRetryPrompt, buildUserPrompt, SYSTEM_PROMPT, type PromptInput } from "../prompt";
import { ModelOutputSchema } from "../schemas";
import type { ModelOutput } from "../types";
import { AnswerCache } from "./cache";
import { ProviderError, type ModelFailureCode, type Provider, type TokenUsage } from "./types";

export const PER_ATTEMPT_TIMEOUT_MS = 35_000;
/** Total server budget for the model, so the browser's 45 s timeout is never hit first. */
export const TOTAL_BUDGET_MS = 40_000;
const BACKOFF_MS = 1_200;
/** Not worth starting a second attempt with less time than this. */
const MIN_RETRY_WINDOW_MS = 6_000;

export class ModelUnavailableError extends Error {
  constructor(
    public code: ModelFailureCode,
    public attempts: number,
    /** HTTP status and wait hint, when there was one. Safe to log. */
    public info: { status?: number; retryAfterMs?: number; retryable?: boolean } = {},
  ) {
    super(`Model unavailable: ${code}`);
    this.name = "ModelUnavailableError";
  }
}

export interface ModelCallResult {
  output: ModelOutput;
  model: string;
  /** 0 when the answer came from the cache. */
  attempts: number;
  usage?: TokenUsage;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function validate(json: unknown): ModelOutput {
  const checked = ModelOutputSchema.safeParse(json);
  if (checked.success) return checked.data;
  throw new ProviderError(
    "invalid_output",
    checked.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; "),
  );
}

const ENTITY = /&(?:#(\d{2,6})|#x([\da-f]{2,5})|amp|quot|apos|lt|gt|nbsp|pound|euro);/gi;
const NAMED: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&apos;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&pound;": "£", "&euro;": "€" };

/** Now and then a model writes "&#163;7,500" for "£7,500". Read back, unless the client wrote it that way. */
export function decodeEntities<T>(value: T, asked: string): T {
  if (typeof value === "string") {
    return value.replace(ENTITY, (e: string, dec?: string, hex?: string) => {
      if (asked.includes(e)) return e;
      const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : 0;
      return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : (NAMED[e.toLowerCase()] ?? e);
    }) as T;
  }
  if (Array.isArray(value)) return value.map((v) => decodeEntities(v, asked)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decodeEntities(v, asked)])) as T;
  return value;
}

/**
 * Ask the model once, and once more if that can help: an invalid answer goes back with what was
 * wrong, a rate limit waits as long as the provider asks (if that fits the time budget), and a
 * brief server or network error is simply tried again. The same for every provider.
 */
export async function callModel(
  provider: Provider,
  input: PromptInput,
  opts: { now?: () => number; budgetMs?: number; sleepFn?: (ms: number) => Promise<void>; cache?: AnswerCache } = {},
): Promise<ModelCallResult> {
  const now = opts.now ?? Date.now;
  const wait = opts.sleepFn ?? sleep;
  const deadline = now() + (opts.budgetMs ?? TOTAL_BUDGET_MS);
  const user = buildUserPrompt(input);
  const key = AnswerCache.key(provider.name, provider.model, SYSTEM_PROMPT, user);
  const known = opts.cache?.get(key);
  if (known) return { output: known, model: provider.model, attempts: 0 };

  let repair = "";
  for (let attempt = 1; ; attempt++) {
    try {
      const reply = await provider.generate({ system: SYSTEM_PROMPT, user: user + repair, timeoutMs: Math.min(PER_ATTEMPT_TIMEOUT_MS, deadline - now()) });
      const output = validate(decodeEntities(reply.json, user));
      opts.cache?.set(key, output);
      return { output, model: provider.model, attempts: attempt, usage: reply.usage };
    } catch (e) {
      const err = e instanceof ProviderError ? e : new ProviderError("upstream_error", undefined, { retryable: false });
      const pause = err.opts.retryAfterMs ?? (err.code === "invalid_output" ? 0 : BACKOFF_MS + Math.random() * 400);
      if (attempt === 2 || !err.retryable || deadline - now() - pause < MIN_RETRY_WINDOW_MS) {
        throw new ModelUnavailableError(err.code, attempt, { ...err.opts, retryable: err.retryable });
      }
      repair = err.code === "invalid_output" ? `\n\n${buildRetryPrompt(err.message)}` : "";
      if (pause > 0) await wait(pause);
    }
  }
}
