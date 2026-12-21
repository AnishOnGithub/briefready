import { callModel, ModelUnavailableError, type ParseFn } from "./anthropic";
import { getModelName, isAiConfigured } from "./config";
import { demoOutputFor } from "./demo-data";
import { buildResult, runRules } from "./pipeline";
import { redact } from "./redact";
import type { AnalysisResult, AnalyzeRequest } from "./types";

export const NOTICES = {
  rulesOnly: "AI analysis unavailable, showing rule-based review.",
  demo: "Demo mode: no AI key is configured, so this is a pre-computed analysis of the sample.",
  demoRules: "Demo mode: no AI key is configured. Showing the rule-based review for your own text.",
  demoReply: "Demo mode: no AI key is configured. The sample uses its pre-computed analysis; the client reply was read by rules only (dates and amounts).",
} as const;

export interface AnalyzeDeps {
  parse?: ParseFn;
  now?: () => number;
  aiConfigured?: boolean;
  sleepFn?: (ms: number) => Promise<void>;
  /** Called with log-safe facts only (no request text). */
  log?: (event: Record<string, unknown>) => void;
}

/**
 * Orchestrates one analysis. Never throws for model problems: it falls back to
 * demo or rules_only so the user always gets a review.
 */
export async function analyze(req: AnalyzeRequest, deps: AnalyzeDeps = {}): Promise<AnalysisResult> {
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const log = deps.log ?? (() => {});

  const red = req.redact ? redact(req.text) : null;
  const replyRed = req.redact && req.reply ? redact(req.reply) : null;
  const text = red?.text ?? req.text;
  const reply = (replyRed?.text ?? req.reply)?.trim() ? (replyRed?.text ?? req.reply) : undefined;
  const sources = { request: text, reply };
  const rules = runRules(text, new Date(startedAt));
  const common = { sources, rules, override: req.projectType, startedAt, now, redacted: Boolean(red) };

  const aiConfigured = deps.aiConfigured ?? isAiConfigured();
  if (!aiConfigured) {
    const demo = demoOutputFor(text);
    log({ event: "analyze", mode: "demo", sample: Boolean(demo), chars: text.length });
    return buildResult({ ...common, mode: "demo", modelOutput: demo, model: demo ? "pre-computed" : undefined, notice: demo ? (reply ? NOTICES.demoReply : NOTICES.demo) : NOTICES.demoRules });
  }

  try {
    const res = await callModel(
      { text, reply, rulesType: rules.projectType, override: req.projectType, vague: rules.vague },
      { parse: deps.parse, now, sleepFn: deps.sleepFn },
    );
    const result = buildResult({ ...common, mode: "full", modelOutput: res.output, model: res.model });
    log({ event: "analyze", mode: "full", attempts: res.attempts, chars: text.length, items: result.items.length, quotes: `${result.meta.verifiedQuotes}/${result.meta.totalQuotes}`, ms: result.meta.ms });
    return result;
  } catch (err) {
    const code = err instanceof ModelUnavailableError ? err.code : "internal_error";
    log({ event: "analyze", mode: "rules_only", reason: code, chars: text.length, ms: now() - startedAt });
    return buildResult({ ...common, mode: "rules_only", modelOutput: null, model: getModelName(), notice: NOTICES.rulesOnly });
  }
}
