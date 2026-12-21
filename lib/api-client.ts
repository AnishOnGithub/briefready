import { AnalysisResultSchema, ApiErrorSchema } from "./schemas";
import type { AnalysisResult, AnalyzeRequest } from "./types";

export const CLIENT_TIMEOUT_MS = 45_000;

export type UiErrorKind =
  | "validation"
  | "rate_limited"
  | "server"
  | "timeout"
  | "offline"
  | "network"
  | "cancelled"
  | "invalid_response";

export interface UiError {
  kind: UiErrorKind;
  title: string;
  message: string;
  retryable: boolean;
}

export type AnalyzeOutcome = { ok: true; result: AnalysisResult } | { ok: false; error: UiError };

const ERR: Record<UiErrorKind, Omit<UiError, "kind" | "message"> & { message: string }> = {
  validation: { title: "Please check the request", message: "The request could not be analysed as sent.", retryable: false },
  rate_limited: { title: "Too many analyses in a row", message: "Please wait a minute, then try again.", retryable: true },
  server: { title: "The server hit a problem", message: "Something went wrong on our side. Your text is still here; please try again.", retryable: true },
  timeout: { title: "This is taking too long", message: "The analysis did not finish within 45 seconds. Please try again.", retryable: true },
  offline: { title: "You appear to be offline", message: "Check your internet connection, then try again. Your text is kept in this tab.", retryable: true },
  network: { title: "Could not reach the server", message: "The connection failed before a reply arrived. Please try again.", retryable: true },
  cancelled: { title: "Analysis cancelled", message: "Nothing was changed. Run it again whenever you are ready.", retryable: true },
  invalid_response: { title: "Unexpected reply", message: "The server's reply could not be read.", retryable: true },
};

const mk = (kind: UiErrorKind, message?: string): UiError => ({ kind, ...ERR[kind], message: message ?? ERR[kind].message });

/**
 * POST /api/analyze with a 45 s timeout and user cancel. Every outcome is mapped to a
 * typed result; this function never throws.
 */
export async function postAnalyze(
  body: AnalyzeRequest,
  opts: { signal?: AbortSignal; fetchFn?: typeof fetch; timeoutMs?: number } = {},
): Promise<AnalyzeOutcome> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { ok: false, error: mk("offline") };

  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, opts.timeoutMs ?? CLIENT_TIMEOUT_MS);
  const onCancel = () => ctrl.abort();
  opts.signal?.addEventListener("abort", onCancel);

  try {
    const res = await (opts.fetchFn ?? fetch)("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    if (!res.ok) {
      const apiErr = ApiErrorSchema.safeParse(json);
      const msg = apiErr.success ? apiErr.data.error.message : undefined;
      if (res.status === 400) return { ok: false, error: mk("validation", msg) };
      if (res.status === 429) return { ok: false, error: mk("rate_limited", msg) };
      return { ok: false, error: mk("server") };
    }
    const parsed = AnalysisResultSchema.safeParse(json);
    if (!parsed.success) return { ok: false, error: mk("invalid_response") };
    return { ok: true, result: parsed.data };
  } catch {
    if (timedOut) return { ok: false, error: mk("timeout") };
    if (opts.signal?.aborted) return { ok: false, error: mk("cancelled") };
    if (typeof navigator !== "undefined" && navigator.onLine === false) return { ok: false, error: mk("offline") };
    return { ok: false, error: mk("network") };
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onCancel);
  }
}
