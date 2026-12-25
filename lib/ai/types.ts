import type { ProviderName } from "../config";

/** Why a model call ended up unusable. Logged as a code; never includes request text. */
export type ModelFailureCode =
  | "timeout"
  | "rate_limited"
  | "upstream_error"
  | "invalid_output"
  | "refused"
  | "auth_error"
  | "bad_request"
  | "network_error";

export interface ProviderRequest {
  system: string;
  user: string;
  timeoutMs: number;
}

export interface TokenUsage {
  inputTokens: number;
  /** Everything billed as output, thinking included. */
  outputTokens: number;
}

export interface ProviderReply {
  /** The parsed JSON answer, not yet checked against our schema. */
  json: unknown;
  usage?: TokenUsage;
}

/** One AI provider. Adapters only translate: retries, repair, budget and validation live in call.ts. */
export interface Provider {
  name: ProviderName;
  model: string;
  /** One request, no retries. Throws ProviderError. */
  generate(req: ProviderRequest): Promise<ProviderReply>;
}

export class ProviderError extends Error {
  constructor(
    public code: ModelFailureCode,
    /** For invalid_output: what was wrong, sent back to the model once. Never logged. */
    message: string = code,
    public opts: {
      status?: number;
      /** How long the provider asked us to wait. */
      retryAfterMs?: number;
      /** False when trying again now cannot help (daily quota used up, bad key). */
      retryable?: boolean;
    } = {},
  ) {
    super(message);
    this.name = "ProviderError";
  }

  get retryable(): boolean {
    return this.opts.retryable ?? !["refused", "auth_error", "bad_request"].includes(this.code);
  }
}
