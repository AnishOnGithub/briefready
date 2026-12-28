import { AnswerCache } from "./ai/cache";
import { callModel, ModelUnavailableError } from "./ai/call";
import { aiAccess, type AiAccess } from "./ai/provider";
import type { Provider } from "./ai/types";
import { isGeminiPaidTier } from "./config";
import { buildResult, runRules } from "./pipeline";
import { redact } from "./redact";
import { threadSource } from "./thread";
import type { AnalysisResult, AnalyzeRequest, Fallback } from "./types";

const NOTICES: Record<Fallback, string> = {
  not_configured: "AI is not set up on this server, so this is the rule-based review.",
  region: "The AI review isn’t offered in your country yet, so this is the rule-based review. Your text was not sent to an AI.",
  busy: "AI is busy right now, showing the rule-based review.",
  unavailable: "The AI review didn’t come through, showing the rule-based review.",
};
export const FREE_TIER_BUSY = "AI is busy right now (free tier limit), showing the rule-based review.";

const noticeFor = (reason: Fallback, provider?: Provider) => (reason === "busy" && provider?.name === "gemini" && !isGeminiPaidTier() ? FREE_TIER_BUSY : NOTICES[reason]);

/** The browser masks before sending, so look for the marks rather than counting here. */
const MASKED = /\[(?:email|phone) hidden\]/;

const sharedCache = new AnswerCache();

export interface AnalyzeDeps {
  /** The provider to use; null forces the rule-based review. Defaults to the configured one. */
  provider?: Provider | null;
  /** The visitor's country code, when the host tells us. */
  country?: string | null;
  now?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
  cache?: AnswerCache;
  /** Called with log-safe facts only (no request text). */
  log?: (event: Record<string, unknown>) => void;
}

/**
 * Orchestrates one analysis. Never throws for model problems: it falls back to the
 * rule-based review, so the user always gets one.
 */
export async function analyze(req: AnalyzeRequest, deps: AnalyzeDeps = {}): Promise<AnalysisResult> {
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const log = deps.log ?? (() => {});

  const messages = req.messages?.filter((m) => m.text.trim()).map((m) => (req.redact ? { ...m, text: redact(m.text).text } : m));
  const thread = messages && threadSource(messages);
  const red = req.redact ? redact(req.text) : null;
  const replyRed = req.redact && req.reply ? redact(req.reply) : null;
  const text = thread?.text ?? red?.text ?? req.text;
  const reply = (replyRed?.text ?? req.reply)?.trim() ? (replyRed?.text ?? req.reply) : undefined;
  const sources = { request: text, ranges: thread?.ranges, reply };
  const rules = runRules(text, new Date(startedAt));
  const context = messages?.filter((m) => m.author === "me").map((m) => m.text).join("\n");
  const common = { sources, context, rules, override: req.projectType, startedAt, now, redacted: Boolean(req.redact) && MASKED.test(`${text}\n${reply ?? ""}`) };

  const access: AiAccess = deps.provider === undefined ? aiAccess(deps.country) : { provider: deps.provider, reason: "not_configured" };
  const { provider } = access;
  const ruleBased = (reason: Fallback) => buildResult({ ...common, mode: "rules_only", modelOutput: null, fallback: reason, notice: noticeFor(reason, provider ?? undefined) });

  if (!provider) {
    const reason = access.reason ?? "not_configured";
    log({ event: "analyze", mode: "rules_only", reason, chars: text.length });
    return ruleBased(reason);
  }

  const ai = { provider: provider.name, model: provider.model };
  try {
    const res = await callModel(
      provider,
      { text, reply, messages, rulesType: rules.projectType, override: req.projectType, vague: rules.vague },
      { now, sleepFn: deps.sleepFn, cache: deps.cache ?? sharedCache },
    );
    const result = buildResult({ ...common, mode: "full", modelOutput: res.output, model: res.model });
    log({ event: "analyze", mode: "full", ...ai, attempts: res.attempts, ...res.usage, chars: text.length, items: result.items.length, quotes: `${result.meta.verifiedQuotes}/${result.meta.totalQuotes}`, ms: result.meta.ms });
    return result;
  } catch (err) {
    const failed = err instanceof ModelUnavailableError ? { reason: err.code, attempts: err.attempts, ...err.info } : { reason: "internal_error" };
    log({ event: "analyze", mode: "rules_only", ...ai, ...failed, chars: text.length, ms: now() - startedAt });
    return ruleBased(failed.reason === "rate_limited" ? "busy" : "unavailable");
  }
}
