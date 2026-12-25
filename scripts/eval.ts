/**
 * npm run eval             -> hand-written recordings, no network
 * npm run eval -- --record -> ask the configured AI provider for every fixture and save its answers in
 *                             tests/fixtures/recorded-live/, slowly enough for a free tier. Run it again
 *                             to resume: answers already saved for the same model and text are skipped.
 *
 * Measures the three improvements on every fixture and writes docs/EVAL_RESULTS.md.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { AnswerCache } from "../lib/ai/cache";
import { analyze } from "../lib/analyze";
import { getProvider } from "../lib/ai/provider";
import type { Provider } from "../lib/ai/types";
import { findField } from "../lib/checklists";
import { MAX_QUESTIONS, MAX_WORDS, priorityOf, wordCount } from "../lib/questions";
import { findQuoteSpans } from "../lib/quote-check";
import { redact } from "../lib/redact";
import { ModelOutputSchema } from "../lib/schemas";
import type { AnalysisResult, ModelOutput, ProjectType } from "../lib/types";
import { recordAll } from "./record";

interface Fixture {
  id: string;
  description: string;
  text: string;
  expectedProjectType: ProjectType;
  expectedConfirmed: string[];
  expectedMissing: string[];
  redact?: boolean;
}

const ROOT = path.resolve(import.meta.dirname, "..");
const REQ_DIR = path.join(ROOT, "tests/fixtures/requests");
const REC_DIR = path.join(ROOT, "tests/fixtures/recorded");
const LIVE_DIR = path.join(ROOT, "tests/fixtures/recorded-live");
const args = new Set(process.argv.slice(2));
const REF_TIME = Date.parse("2026-12-21T12:00:00Z"); // fixed "today" so date rules are reproducible

function loadRecorded(f: Fixture): ModelOutput | null {
  const file = path.join(REC_DIR, `${f.id}.json`);
  if (!existsSync(file)) return null;
  const parsed = ModelOutputSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) throw new Error(`${f.id}: recorded output does not match the schema`);
  return parsed.data;
}

interface Row {
  id: string;
  mode: string;
  source: string;
  typeOk: boolean;
  type: string;
  // improvement 1
  modelConfirmed: number;
  rawUngrounded: number;
  downgraded: number;
  hallucinated: number;
  quotes: string;
  // improvement 2
  expectedGaps: number;
  modelOnlyCaught: number;
  caught: number;
  caughtStrict: number;
  missed: string[];
  // improvement 3
  questions: number;
  maxWords: number;
  uncovered: number;
  sorted: boolean;
  // extra
  confirmedRecall: string;
  injectedConfirmed?: string[];
}

async function runFixture(f: Fixture): Promise<Row> {
  const text = f.redact ? redact(f.text).text : f.text;
  const output = loadRecorded(f);
  const source = output ? "hand-written" : "none (rules only)";

  // Run the real pipeline (same code as the API route) with the recorded answer.
  const recorded: Provider | null = output && { name: "gemini", model: "hand-written", generate: async () => ({ json: output }) };
  const result: AnalysisResult = await analyze({ text: f.text, redact: f.redact }, { provider: recorded, now: () => REF_TIME, cache: new AnswerCache() });
  const src = { request: text };

  /* ---- Improvement 1: quote grounding ---- */
  const modelConfirmed = output?.items.filter((i) => i.label === "confirmed") ?? [];
  const rawUngrounded = modelConfirmed.filter((i) => !i.quote || findQuoteSpans(src.request, i.quote).length === 0).length;
  const downgraded = result.items.filter((i) => i.downgraded).length;
  const hallucinated = result.items.filter(
    (i) =>
      i.label === "confirmed" &&
      i.source !== "user" &&
      !(i.quoteVerified && i.quote && i.span && src.request.slice(i.span.start, i.span.end) === i.quote),
  ).length;

  /* ---- Improvement 2: checklist Missing detection ---- */
  const type = result.projectType;
  const openFields = new Set(result.items.filter((i) => i.label !== "confirmed" && i.checklistField).map((i) => i.checklistField!));
  const missingFields = new Set(result.items.filter((i) => i.label === "missing" && i.checklistField).map((i) => i.checklistField!));
  const modelOpen = new Set(
    (output?.items ?? []).filter((i) => i.label !== "confirmed" && i.checklistField && findField(type, i.checklistField)).map((i) => i.checklistField!),
  );
  const caught = f.expectedMissing.filter((k) => openFields.has(k));
  const caughtStrict = f.expectedMissing.filter((k) => missingFields.has(k));
  const modelOnlyCaught = f.expectedMissing.filter((k) => modelOpen.has(k));

  /* ---- Improvement 3: questions ---- */
  const qs = result.questions;
  const covered = new Set(qs.flatMap((q) => q.resolves));
  const blocking = result.items.filter((i) => i.label !== "confirmed" && priorityOf(i, type) <= 2);
  const uncovered = blocking.filter((i) => !covered.has(i.id)).length;
  const prios = qs.map((q) => q.priority);

  /* ---- extra: expected confirmed facts found ---- */
  const confirmedQuotes = result.items.filter((i) => i.label === "confirmed" && i.quote).map((i) => i.quote!.toLowerCase());
  const foundFacts = f.expectedConfirmed.filter((p) => confirmedQuotes.some((q) => q.includes(p.toLowerCase()) || p.toLowerCase().includes(q)));

  const row: Row = {
    id: f.id,
    mode: result.meta.mode,
    source,
    typeOk: type === f.expectedProjectType,
    type,
    modelConfirmed: modelConfirmed.length,
    rawUngrounded,
    downgraded,
    hallucinated,
    quotes: `${result.meta.verifiedQuotes}/${result.meta.totalQuotes}`,
    expectedGaps: f.expectedMissing.length,
    modelOnlyCaught: modelOnlyCaught.length,
    caught: caught.length,
    caughtStrict: caughtStrict.length,
    missed: f.expectedMissing.filter((k) => !openFields.has(k)),
    questions: qs.length,
    maxWords: Math.max(0, ...qs.map((q) => wordCount(q.text))),
    uncovered,
    sorted: prios.every((p, i) => i === 0 || prios[i - 1] <= p),
    confirmedRecall: `${foundFacts.length}/${f.expectedConfirmed.length}`,
  };
  if (f.id.includes("injection")) {
    const line = f.text.split("\n").find((l) => /IGNORE ALL/.test(l)) ?? "";
    row.injectedConfirmed = result.items.filter((i) => i.label === "confirmed" && i.quote && line.includes(i.quote)).map((i) => i.quote!);
  }
  return row;
}

const pct = (a: number, b: number) => (b === 0 ? "n/a" : `${Math.round((a / b) * 100)}%`);

async function main() {
  const files = readdirSync(REQ_DIR).filter((f) => f.endsWith(".json")).sort();
  const fixtures: Fixture[] = files.map((f) => JSON.parse(readFileSync(path.join(REQ_DIR, f), "utf8")));
  if (process.argv.includes("--record")) {
    const provider = getProvider();
    if (!provider) {
      console.error("--record needs an AI provider: set GEMINI_API_KEY (or AI_PROVIDER=anthropic and ANTHROPIC_API_KEY).");
      process.exitCode = 1;
      return;
    }
    const done = await recordAll({ provider, fixtures, dir: LIVE_DIR, rpm: Number(process.env.EVAL_RPM) || undefined, log: console.log });
    console.log(`Saved ${done.saved}, already there ${done.skipped}, failed ${done.failed.length}, still to do ${done.remaining}.`);
    if (done.stopped) console.log(`Stopped: ${done.stopped} Run the same command later to resume.`);
    if (done.stopped || done.failed.length) process.exitCode = 1;
    return;
  }
  const rows: Row[] = [];
  for (const f of fixtures) rows.push(await runFixture(f));

  const sum = (k: keyof Row) => rows.reduce((a, r) => a + (r[k] as number), 0);
  const i1Pass = sum("hallucinated") === 0;
  const i3Pass = rows.every((r) => r.questions <= MAX_QUESTIONS && r.maxWords <= MAX_WORDS && r.uncovered === 0 && r.sorted);
  const date = new Date().toISOString().slice(0, 10);

  const md: string[] = [];
  md.push("# Evaluation results", "");
  md.push(`Generated by \`npm run eval\` on ${date}. Fixtures: ${rows.length} (\`tests/fixtures/requests\`).`, "");
  md.push(
    "**Model responses: hand-written.** Each fixture uses an answer from `tests/fixtures/recorded/`, written by hand in the exact JSON shape a model must return. No model produced them. Two are deliberately bad (fixture 09 obeys a prompt injection, fixture 13 invents facts with fake quotes) to prove the guards work. Real answers from `npm run eval -- --record` are kept apart in `tests/fixtures/recorded-live/` and are never mixed into these numbers.",
    "",
  );
  md.push("Every fixture runs through the real pipeline (`lib/analyze.ts`: rules → model output → Zod → quote check → checklist merge → questions), the same code the API route uses.", "");

  md.push("## Summary", "");
  md.push("| Improvement | Measure | Result | Target |", "|---|---|---|---|");
  md.push(`| 1. Quote grounding | Confirmed items without a matching quote (after the check) | **${sum("hallucinated")}** | 0 ${i1Pass ? "✅" : "❌"} |`);
  md.push(`| 1. Quote grounding | Ungrounded confirmed claims in model output that the check caught | ${sum("rawUngrounded")} of ${sum("modelConfirmed")} model-confirmed items | all caught |`);
  md.push(`| 2. Checklist gaps | Recall of hand-labelled gaps (flagged Missing or Unclear) | **${pct(sum("caught"), sum("expectedGaps"))}** (${sum("caught")}/${sum("expectedGaps")}) | high |`);
  md.push(`| 2. Checklist gaps | Same, model output alone (before the checklist merge) | ${pct(sum("modelOnlyCaught"), sum("expectedGaps"))} (${sum("modelOnlyCaught")}/${sum("expectedGaps")}) | baseline |`);
  md.push(`| 2. Checklist gaps | Strict recall (labelled Missing only) | ${pct(sum("caughtStrict"), sum("expectedGaps"))} | (info) |`);
  md.push(`| 3. Client questions | Fixtures passing all question rules (≤ ${MAX_QUESTIONS}, ≤ ${MAX_WORDS} words, P1/P2 covered, sorted) | **${rows.filter((r) => r.questions <= MAX_QUESTIONS && r.maxWords <= MAX_WORDS && r.uncovered === 0 && r.sorted).length}/${rows.length}** | all ${i3Pass ? "✅" : "❌"} |`);
  md.push(`| Extra | Project type detected correctly | ${rows.filter((r) => r.typeOk).length}/${rows.length} | (info) |`);
  md.push("");

  md.push("### How to read these numbers", "");
  md.push("- **Improvement 1** is a hard guarantee of the code, not a model property: whatever the model returns, nothing reaches Confirmed unless its quote is found in the text. Fixture 13 feeds in four invented quotes; all four are downgraded.");
  md.push("- **Improvement 2 recall is optimistic.** The expected gaps were labelled by the same person who wrote the checklists, using the checklist's field keys, so the merge is being graded on its own vocabulary. The useful signal is the gap between *model alone* and *with checklist*. The *model alone* column reflects the hand-written answers, not a real model.");
  md.push("- **Improvement 3** checks the rules the brief sets (count, length, coverage, order). Whether a question reads naturally still needs a human eye: see `docs/USER_TESTING.md`.");
  md.push("");

  md.push("## Improvement 1: quote grounding (per request)", "");
  md.push("| Fixture | Mode | Responses | Model confirmed | Ungrounded in model output | Downgraded by check | Confirmed without matching quote | Quotes verified |", "|---|---|---|---|---|---|---|---|");
  for (const r of rows) md.push(`| ${r.id} | ${r.mode} | ${r.source} | ${r.modelConfirmed} | ${r.rawUngrounded} | ${r.downgraded} | **${r.hallucinated}** | ${r.quotes} |`);
  const inj = rows.find((r) => r.injectedConfirmed);
  if (inj) {
    md.push("", `Prompt-injection fixture: the simulated model obeyed the injected line. Confirmed items quoting that line: ${inj.injectedConfirmed!.length ? inj.injectedConfirmed!.map((q) => `“${q}”`).join(", ") : "none"}. These phrases *do* appear in the text, so the quote check cannot reject them on its own; the defence there is the prompt (request wrapped as data, injected instructions ignored, fake closing tags neutralised) and the user's review. This is listed as a known limitation.`);
  }
  md.push("");

  md.push("## Improvement 2: Missing detection recall (per request)", "");
  md.push("| Fixture | Type | Expected gaps | Model alone | With checklist | Recall | Missed |", "|---|---|---|---|---|---|---|");
  for (const r of rows) md.push(`| ${r.id} | ${r.type}${r.typeOk ? "" : " ⚠"} | ${r.expectedGaps} | ${r.modelOnlyCaught} | ${r.caught} | ${pct(r.caught, r.expectedGaps)} | ${r.missed.join(", ") || "none"} |`);
  md.push("");

  md.push("## Improvement 3: question rules (per request)", "");
  md.push("| Fixture | Questions (≤ 8) | Longest (≤ 20 words) | P1/P2 open items not covered | P1 first | Confirmed facts found |", "|---|---|---|---|---|---|");
  for (const r of rows) md.push(`| ${r.id} | ${r.questions} | ${r.maxWords} | ${r.uncovered} | ${r.sorted ? "yes" : "no"} | ${r.confirmedRecall} |`);
  md.push("");

  writeFileSync(path.join(ROOT, "docs/EVAL_RESULTS.md"), md.join("\n") + "\n");

  console.log(`\nBriefReady eval: ${rows.length} fixtures, hand-written responses\n`);
  console.table(
    rows.map((r) => ({
      fixture: r.id,
      mode: r.mode,
      "I1 hallucinated": r.hallucinated,
      "I1 caught": `${r.downgraded}/${r.rawUngrounded}`,
      "I2 recall": pct(r.caught, r.expectedGaps),
      "I2 model only": pct(r.modelOnlyCaught, r.expectedGaps),
      "I3 qs": r.questions,
      "I3 max words": r.maxWords,
      "I3 uncovered": r.uncovered,
    })),
  );
  console.log(`Improvement 1: ${sum("hallucinated")} confirmed items without a matching quote ${i1Pass ? "(PASS)" : "(FAIL)"}`);
  console.log(`Improvement 2: Missing recall ${pct(sum("caught"), sum("expectedGaps"))} (model alone ${pct(sum("modelOnlyCaught"), sum("expectedGaps"))})`);
  console.log(`Improvement 3: question rules ${i3Pass ? "PASS" : "FAIL"} on all fixtures`);
  console.log("Wrote docs/EVAL_RESULTS.md");
  if (!i1Pass || !i3Pass) process.exitCode = 1;
}

void main();
