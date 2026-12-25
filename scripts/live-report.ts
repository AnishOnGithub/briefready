import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PRICES } from "../lib/ai/prices";
import { ModelOutputSchema } from "../lib/schemas";
import type { Fixture } from "./fixtures";
import type { Recording } from "./record";
import { metricsTable, pct, runFixture, type Run } from "./run";
import { LABELS, prf, total } from "./score";

export interface LiveSet {
  provider: string;
  model: string;
  dates: string[];
  runs: { run: Run; rec: Recording }[];
  /** Saved answers that no longer match their request, or fail the schema. */
  stale: number;
}

/** Real answers saved by `npm run eval -- --record`, put through the same pipeline as the app. */
export async function loadLive(dir: string, fixtures: Fixture[]): Promise<LiveSet> {
  const byId = new Map(fixtures.map((f) => [f.id, f]));
  const set: LiveSet = { provider: "", model: "", dates: [], runs: [], stale: 0 };
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const rec: Recording = JSON.parse(readFileSync(path.join(dir, file), "utf8"));
    if (rec.kind !== "live") throw new Error(`${file} is not a live recording`);
    set.provider = rec.provider;
    set.model = rec.model;
    if (!set.dates.includes(rec.date)) set.dates.push(rec.date);
    const fixture = byId.get(path.basename(file, ".json"));
    const output = ModelOutputSchema.safeParse(rec.output);
    if (!fixture || !output.success) set.stale++;
    else set.runs.push({ run: await runFixture(fixture, output.data), rec });
  }
  return set;
}

const quantile = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil(q * xs.length) - 1)];
const two = (n: number) => n.toFixed(2);

export function liveReport(sets: LiveSet[], rules: Run[]): string[] {
  const out = ["## AI review, from live answers", ""];
  const full = sets.filter((s) => s.runs.length > 0);
  if (full.length === 0) {
    return [...out, "**Not measured yet.** No live answers have been recorded: that needs a Gemini key. Run `npm run eval -- --record`, then `npm run eval`. Until then nothing here says how accurate the AI review is.", ""];
  }
  for (const s of full) {
    const scores = s.runs.map((r) => r.run.score);
    const ids = new Set(s.runs.map((r) => r.run.fixture.id));
    const t = total(scores);
    const ms = s.runs.map((r) => r.rec.ms);
    const price = PRICES[s.model];
    const costs = price ? s.runs.flatMap((r) => (r.rec.usage ? [(r.rec.usage.inputTokens * price.input + r.rec.usage.outputTokens * price.output) / 1e6] : [])) : [];
    out.push(
      `### ${s.provider}, ${s.model}`,
      "",
      `Recorded ${s.dates.sort().join(", ")}. ${s.runs.length} requests, compared with the rule-based review of the same ones.`,
      "",
      ...metricsTable([
        ["AI review", scores],
        ["Rules only", rules.filter((r) => ids.has(r.fixture.id)).map((r) => r.score)],
      ]),
      "",
      "| Label | Precision | Recall | F1 |",
      "|---|---|---|---|",
      ...LABELS.map((l) => {
        const x = prf(t.matrix, l);
        return `| ${l} | ${two(x.precision)} | ${two(x.recall)} | ${two(x.f1)} |`;
      }),
      "",
      "Rows are the hand label, columns what the review said (checklist topics and features):",
      "",
      `| | ${LABELS.join(" | ")} |`,
      "|---|---|---|---|",
      ...LABELS.map((e) => `| **${e}** | ${LABELS.map((g) => t.matrix[e][g]).join(" | ")} |`),
      "",
      `- **Confirmed points without a matching quote:** ${s.runs.reduce((n, r) => n + r.run.ungrounded, 0)} (must be 0). The check moved ${s.runs.reduce((n, r) => n + r.run.result.items.filter((i) => i.downgraded).length, 0)} of the AI's Confirmed points down to Unclear.`,
      `- **“Check this” flags:** on ${pct(t.flaggedWrong)} of the labels that are wrong (higher is better) and on ${pct(t.flaggedRight)} of the labels that are right (lower is better).`,
      `- **Time per request:** median ${(quantile(ms, 0.5) / 1000).toFixed(1)} s, 95th percentile ${(quantile(ms, 0.95) / 1000).toFixed(1)} s.`,
      costs.length ? `- **Cost per request at the paid rate:** $${(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(5)} on average (${PRICES[s.model].note}).` : "- **Cost per request:** no price or token counts for this model.",
      ...(s.stale ? [`- ${s.stale} saved answers were skipped: the request changed or the answer does not fit the schema.`] : []),
      "",
    );
  }
  return out;
}
