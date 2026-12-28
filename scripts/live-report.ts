import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PRICES } from "../lib/ai/prices";
import { ModelOutputSchema } from "../lib/schemas";
import type { Fixture } from "./fixtures";
import type { Recording } from "./record";
import type { Served } from "./record-served";
import { judge, metricsTable, pct, recallProblems, runFixture, type Run } from "./run";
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
/** Precision, recall and F1 of every label, for several reviews of the same requests. */
function labelTable(columns: Array<[string, Run[]]>): string[] {
  const totals = columns.map(([, rs]) => total(rs.map((r) => r.score)).matrix);
  const cell = (m: (typeof totals)[number], l: (typeof LABELS)[number]) => {
    const x = prf(m, l);
    return `${two(x.precision)} / ${two(x.recall)} / ${two(x.f1)}`;
  };
  return [`| Label (precision / recall / F1) | ${columns.map(([n]) => n).join(" | ")} |`, `|---|${columns.map(() => "---|").join("")}`, ...LABELS.map((l) => `| ${l} | ${totals.map((m) => cell(m, l)).join(" | ")} |`)];
}
/** Rows are the hand label, columns what the review said. */
function confusion(name: string, rs: Run[]): string[] {
  const m = total(rs.map((r) => r.score)).matrix;
  return [`| ${name} | said ${LABELS.join(" | said ")} |`, "|---|---|---|---|", ...LABELS.map((e) => `| **should be ${e}** | ${LABELS.map((g) => m[e][g]).join(" | ")} |`), ""];
}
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

export interface ServedSet {
  model: string;
  dates: string[];
  reviews: { run: Run; served: Served }[];
}

/** Reviews that a running copy of the site returned, saved by scripts/record-served.ts. */
export function loadServed(dir: string, fixtures: Fixture[]): ServedSet {
  const set: ServedSet = { model: "", dates: [], reviews: [] };
  for (const f of fixtures) {
    const file = path.join(dir, `${f.id}.json`);
    if (!existsSync(file)) continue;
    const served: Served = JSON.parse(readFileSync(file, "utf8"));
    if (served.kind !== "served" || served.result.meta.mode !== "full") throw new Error(`${file} is not a served AI review`);
    if (served.text !== f.text) continue;
    set.model = served.model;
    if (!set.dates.includes(served.at.slice(0, 10))) set.dates.push(served.at.slice(0, 10));
    set.reviews.push({ run: judge(f, served.result), served });
  }
  return set;
}

/** The models side by side, on the requests that every one of them reviewed. */
export function servedReport(sets: ServedSet[], rules: Run[]): string[] {
  const full = sets.filter((s) => s.reviews.length > 0);
  if (full.length === 0) return ["**Not measured yet.** No reviews from a running copy have been saved.", ""];
  const shared = new Set(rules.map((r) => r.fixture.id).filter((id) => full.every((s) => s.reviews.some((r) => r.run.fixture.id === id))));
  const own = rules.filter((r) => shared.has(r.fixture.id));
  const sides = full.map((s) => ({ ...s, reviews: s.reviews.filter((r) => shared.has(r.run.fixture.id)) }));
  const runs = (s: ServedSet) => s.reviews.map((r) => r.run);
  const totals = (s: ServedSet) => total(runs(s).map((r) => r.score));
  const items = (s: ServedSet) => runs(s).flatMap((r) => r.result.items);
  const usage = (s: ServedSet) => s.reviews.flatMap((r) => r.served.usage ?? []);
  const mean = (s: ServedSet, get: (u: NonNullable<Served["usage"]>) => number) => usage(s).reduce((n, u) => n + get(u), 0) / usage(s).length;
  const row = (name: string, rule: string, get: (s: ServedSet) => string) => `| ${name} | ${rule} | ${sides.map(get).join(" | ")} |`;
  const cost = (s: ServedSet) => {
    const price = PRICES[s.model];
    return price && usage(s).length ? `$${mean(s, (u) => (u.inputTokens * price.input + u.outputTokens * price.output) / 1e6).toFixed(4)}` : "not known";
  };
  const held = (rs: Run[]) => pct(total(rs.filter((r) => r.fixture.holdout).map((r) => r.score)).labels);
  const worst = (rs: Run[]) => {
    const wrong = new Map<string, number>();
    for (const p of rs.flatMap((r) => r.score.pairs)) if (p.expected !== p.got) wrong.set(p.what, (wrong.get(p.what) ?? 0) + 1);
    const [top] = [...wrong].sort((a, b) => b[1] - a[1]);
    return top ? `${top[0]}, ${top[1]} of ${[...wrong.values()].reduce((a, b) => a + b, 0)}` : "none";
  };
  const seconds = (s: ServedSet) => [0.5, 0.95].map((q) => `${two(quantile(s.reviews.map((r) => r.served.result.meta.ms), q) / 1000)} s`).join(", ");
  return [
    `Reviews of ${shared.size} requests as a running copy of the site returned them (${[...new Set(sides.flatMap((s) => s.dates))].sort().join(", ")}), one answer each. They include the quote check and the rules' safety net, so this is what a user gets, not what the model said on its own. A model answers differently each time, so a gap of a few points may be chance. The set before this one, on 28 December, found 125 of 125 features and gave the right label for 571 of 604 topics.`,
    "",
    "The answers are left as the site gave them. In one (01) the AI took “how much this would cost” for a Confirmed budget. The app has rejected that since, and the scores below do not include the fix.",
    "",
    ...metricsTable([["Rules only", own.map((r) => r.score)], ...sides.map((s): [string, Run["score"][]] => [s.model, runs(s).map((r) => r.score)])]),
    row("Label accuracy on the held-back requests only", held(own), (s) => held(runs(s))),
    row("Topic labelled wrongly most often", worst(own), (s) => worst(runs(s))),
    row("Confirmed points without a matching quote (must be 0)", String(own.reduce((n, r) => n + r.ungrounded, 0)), (s) => String(runs(s).reduce((n, r) => n + r.ungrounded, 0))),
    row("Features the rules find and this review loses (must be 0)", "n/a", (s) => String(recallProblems(runs(s), own).length)),
    row("Hallucinated Confirmed points: the AI confirmed it, no such words in the text. The quote check moved them to Unclear", "n/a", (s) => String(items(s).filter((i) => i.downgraded).length)),
    row("Points the safety net added from the rules", "n/a", (s) => String(items(s).filter((i) => i.source === "rules").length)),
    row("Wrong labels that say “Check this” (higher is better)", "n/a", (s) => pct(totals(s).flaggedWrong)),
    row("Right labels that say “Check this” (lower is better)", "n/a", (s) => pct(totals(s).flaggedRight)),
    row("Time per review, median and 95th percentile", "n/a", seconds),
    row("Tokens per review, average", "n/a", (s) => (usage(s).length ? `${Math.round(mean(s, (u) => u.inputTokens))} in, ${Math.round(mean(s, (u) => u.outputTokens))} out` : "not known")),
    row("Cost per review at the paid rate", "$0", cost),
    "",
    "Per label, over checklist topics and features together:",
    "",
    ...labelTable([["Rules only", own], ...sides.map((s): [string, Run[]] => [s.model, runs(s)])]),
    "",
    "Confusion matrices. Rows are the hand label, columns what the review said:",
    "",
    ...confusion("Rules only", own),
    ...sides.flatMap((s) => confusion(s.model, runs(s))),
    `Prices: ${sides.map((s) => `${s.model}, ${PRICES[s.model]?.note ?? "not known"}`).join("; ")}. Within the free tier a review costs nothing.`,
    "",
  ];
}
