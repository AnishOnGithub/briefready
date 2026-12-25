import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { AnswerCache } from "../lib/ai/cache";
import { callModel, ModelUnavailableError } from "../lib/ai/call";
import type { Provider, TokenUsage } from "../lib/ai/types";
import { buildUserPrompt, SYSTEM_PROMPT } from "../lib/prompt";
import { redact } from "../lib/redact";
import { runRules } from "../lib/rules";
import type { ModelOutput } from "../lib/types";

/** One saved live answer. */
export interface Recording {
  kind: "live";
  provider: string;
  model: string;
  date: string;
  inputHash: string;
  /** Time the whole call took, a repair retry included. */
  ms: number;
  attempts: number;
  usage?: TokenUsage;
  output: ModelOutput;
}

/** Slow enough for a free tier whose exact limits are only shown inside AI Studio. EVAL_RPM changes it. */
const DEFAULT_RPM = 5;
const MAX_RATE_LIMIT_WAITS = 4;

export interface RecordInput {
  provider: Provider;
  fixtures: Array<{ id: string; text: string; redact?: boolean }>;
  dir: string;
  rpm?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
}
export interface RecordSummary {
  saved: number;
  skipped: number;
  failed: string[];
  remaining: number;
  /** Set when the run ended early (daily limit, bad key). */
  stopped?: string;
}

/**
 * Ask the provider for every fixture and save each answer with its provider, model, date, latency
 * and token counts. Answers already saved for the same prompt are skipped, so an interrupted run resumes.
 */
export async function recordAll(input: RecordInput): Promise<RecordSummary> {
  const { provider, fixtures } = input;
  const now = input.now ?? Date.now;
  const sleep = input.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = input.log ?? (() => {});
  const gap = 60_000 / (input.rpm ?? DEFAULT_RPM);
  const dir = path.join(input.dir, `${provider.name}-${provider.model}`.replace(/[^\w.-]/g, "_"));
  mkdirSync(dir, { recursive: true });

  const out: RecordSummary = { saved: 0, skipped: 0, failed: [], remaining: fixtures.length };
  let last = -Infinity;
  for (const f of fixtures) {
    const text = f.redact ? redact(f.text).text : f.text;
    const rules = runRules(text);
    const prompt = { text, rulesType: rules.projectType, vague: rules.vague };
    const inputHash = AnswerCache.key(SYSTEM_PROMPT, buildUserPrompt(prompt)).slice(0, 16);
    const file = path.join(dir, `${f.id}.json`);
    if (existsSync(file) && JSON.parse(readFileSync(file, "utf8")).inputHash === inputHash) {
      out.skipped++;
      out.remaining--;
      continue;
    }

    for (let waits = 0; ; waits++) {
      const pause = last + gap - now();
      if (pause > 0) await sleep(pause);
      const started = now();
      last = started;
      try {
        const res = await callModel(provider, prompt, { now, sleepFn: sleep });
        const record = {
          kind: "live",
          provider: provider.name,
          model: provider.model,
          date: new Date(started).toISOString().slice(0, 10),
          inputHash,
          ms: now() - started,
          attempts: res.attempts,
          usage: res.usage ?? null,
          output: res.output,
        };
        writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
        out.saved++;
        out.remaining--;
        log(`saved ${f.id} (${record.ms} ms)`);
        break;
      } catch (e) {
        if (!(e instanceof ModelUnavailableError)) throw e;
        if (e.code === "auth_error") return { ...out, stopped: "the provider refused the API key." };
        if (e.code === "rate_limited") {
          if (e.info.retryable === false) return { ...out, stopped: "today's free quota is used up." };
          if (waits >= MAX_RATE_LIMIT_WAITS) return { ...out, stopped: "still rate limited after several waits." };
          const ms = e.info.retryAfterMs ?? 15_000 * 2 ** waits;
          log(`rate limited, waiting ${Math.round(ms / 1000)} s`);
          await sleep(ms);
          continue;
        }
        out.failed.push(f.id);
        log(`failed ${f.id}: ${e.code}${e.info.status ? ` (${e.info.status})` : ""}`);
        break;
      }
    }
  }
  return out;
}
