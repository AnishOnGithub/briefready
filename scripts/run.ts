import { AnswerCache } from "../lib/ai/cache";
import type { Provider } from "../lib/ai/types";
import { analyze } from "../lib/analyze";
import { MAX_QUESTIONS, priorityOf, questionProblems } from "../lib/questions";
import { redact } from "../lib/redact";
import type { AnalysisResult, ModelOutput } from "../lib/types";
import { messagesOf, readText, REF_TIME, type Fixture } from "./fixtures";
import { scoreFixture, total, type Score, type Totals } from "./score";

const log = () => {};

export interface Run {
  fixture: Fixture;
  result: AnalysisResult;
  score: Score;
  /** Confirmed points whose quote is not at the place it claims in the text. Must be 0. */
  ungrounded: number;
  questionFaults: string[];
}

export async function runFixture(fixture: Fixture, output: ModelOutput | null): Promise<Run> {
  const provider: Provider | null = output && { name: "gemini", model: "saved-answer", generate: async () => ({ json: output }) };
  const result = await analyze({ text: fixture.me ? "" : fixture.text, messages: messagesOf(fixture), redact: fixture.redact }, { provider, now: () => REF_TIME, cache: new AnswerCache(), log });
  return judge(fixture, result);
}

/** Score a finished review, wherever it was made. */
export function judge(fixture: Fixture, result: AnalysisResult): Run {
  const text = fixture.redact ? redact(readText(fixture)).text : readText(fixture);
  const ungrounded = result.items.filter((i) => i.label === "confirmed" && !(i.quoteVerified && i.quote && i.span && text.slice(i.span.start, i.span.end) === i.quote)).length;

  const qs = result.questions;
  const covered = new Set(qs.flatMap((q) => q.resolves));
  const open = result.items.filter((i) => i.label !== "confirmed" && priorityOf(i, result.projectType) <= 2 && !covered.has(i.id));
  const questionFaults = [
    ...qs.flatMap((q) => questionProblems(q.text).map((p) => `“${q.text}” ${p}`)),
    ...(qs.length > MAX_QUESTIONS ? [`${qs.length} questions`] : []),
    ...(new Set(qs.map((q) => q.text.toLowerCase())).size < qs.length ? ["the same question twice"] : []),
    ...(qs.some((q, i) => i > 0 && qs[i - 1].priority > q.priority) ? ["not in order of priority"] : []),
    ...(open.length > 0 && qs.length < MAX_QUESTIONS ? [`no question for: ${open.map((i) => i.text).join("; ")}`] : []),
  ];
  return { fixture, result, score: scoreFixture(fixture, result, text), ungrounded, questionFaults };
}

export const pct = ([a, b]: [number, number]) => (b === 0 ? "n/a" : `${a === b ? 100 : Math.min(99, Math.round((a / b) * 100))}% (${a}/${b})`);

const ROWS: Array<[string, (t: Totals) => string]> = [
  ["Project type", (t) => pct([t.typeOk, t.n])],
  ["Gaps found (labelled Missing or Unclear, not shown as Confirmed)", (t) => pct(t.gaps)],
  ["Label accuracy (right one of the three)", (t) => pct(t.labels)],
  ["Payment terms, revisions and ownership: right label (nearly always Missing, not in the scores above)", (t) => pct(t.contract)],
  ["Features found", (t) => pct(t.features)],
  ["Feature points that are real features", (t) => pct(t.featurePrecision)],
  ["Budget read correctly (currency, limits, approximate or not)", (t) => pct(t.budget)],
  ["Date read correctly", (t) => pct(t.date)],
];

export function metricsTable(columns: Array<[string, Score[]]>): string[] {
  const totals = columns.map(([, s]) => total(s));
  return [`| Measure | ${columns.map(([n, s]) => `${n} (${s.length})`).join(" | ")} |`, `|---|${columns.map(() => "---|").join("")}`, ...ROWS.map(([name, get]) => `| ${name} | ${totals.map(get).join(" | ")} |`)];
}

/**
 * The AI review must find at least the features the rules find on the same request. Compared one
 * feature at a time, so a gain on one request cannot hide a loss on another.
 */
export function recallProblems(ai: Run[], rules: Run[]): string[] {
  const byId = new Map(rules.map((r) => [r.fixture.id, r]));
  return ai.flatMap((run) => {
    const own = byId.get(run.fixture.id)?.score.features ?? [];
    return run.score.features.filter((f, n) => f.got === "missing" && own[n] && own[n].got !== "missing").map((f) => `${run.fixture.id}: ${f.what} is found by the rules but not in the AI review`);
  });
}
