/**
 * npm run eval             -> rules on every fixture, the hand-written answers, and any saved live
 *                             answers or reviews. No network.
 * npm run eval -- --record -> ask the configured AI provider for every fixture and save its answers in
 *                             tests/fixtures/recorded-live/, slowly enough for a free tier. Run it again
 *                             to resume: answers already saved for the same model and text are skipped.
 *
 * Writes docs/EVAL_RESULTS.md, and lib/eval-summary.json for the line under the results in the app. Fails when a Confirmed point has no matching quote, a question reads badly, or an AI review
 * loses a feature the rules find.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getProvider } from "../lib/ai/provider";
import type { EvalSummary } from "../lib/eval-summary";
import { ModelOutputSchema } from "../lib/schemas";
import type { ModelOutput } from "../lib/types";
import { FIXTURES_DIR, loadFixtures, loadThreads, type Fixture } from "./fixtures";
import { liveReport, loadLive, loadServed, servedReport } from "./live-report";
import { recordAll } from "./record";
import { SERVED_DIR } from "./record-served";
import { metricsTable, pct, recallProblems, runFixture, type Run } from "./run";
import { total } from "./score";
import { loadOwned, scoreOwned, type OwnedRun } from "./score-owned";
import { loadRisk, scoreRisk, type RiskScore } from "./score-risk";
import { scoreThread, type ThreadScore } from "./score-threads";

const DOC = path.resolve(import.meta.dirname, "../docs/EVAL_RESULTS.md");
const SUMMARY = path.resolve(import.meta.dirname, "../lib/eval-summary.json");
const LIVE_DIR = path.join(FIXTURES_DIR, "recorded-live");

function handWritten(id: string): ModelOutput | null {
  const file = path.join(FIXTURES_DIR, "recorded", `${id}.json`);
  return existsSync(file) ? ModelOutputSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : null;
}

/** How well the scope rules spot changes after an agreement. */
function scopeTable(sets: Array<[string, ThreadScore[]]>): string[] {
  const row = (name: string, get: (s: ThreadScore[]) => [number, number]) => `| ${name} | ${sets.map(([, s]) => pct(get(s))).join(" | ")} |`;
  const count = (s: ThreadScore[], f: (t: ThreadScore) => number) => s.reduce((n, t) => n + f(t), 0);
  return [
    `| Measure | ${sets.map(([n, s]) => `${n} (${s.length})`).join(" | ")} |`,
    `|---|${sets.map(() => "---|").join("")}`,
    row("Conversations with every author right", (s) => [count(s, (t) => Number(t.authorsOk)), s.length]),
    ...(["added", "changed", "removed"] as const).flatMap((type) => [
      row(`${type}: alerts that are real changes (precision)`, (s) => [count(s, (t) => t.matched.filter((m) => m.alert.type === type).length), count(s, (t) => t.alerts.filter((a) => a.type === type).length)]),
      row(`${type}: real changes that raise an alert (recall)`, (s) => [count(s, (t) => t.matched.filter((m) => m.alert.type === type).length), count(s, (t) => t.expected.filter((c) => c.type === type).length)]),
    ]),
    row("Alerts with the right quote", (s) => [count(s, (t) => t.matched.filter((m) => m.quoteOk).length), count(s, (t) => t.alerts.length)]),
    row("Alerts with the right before and after", (s) => [count(s, (t) => t.matched.filter((m) => m.valuesOk).length), count(s, (t) => t.alerts.length)]),
  ];
}

/** The six online store requests. The first run was on 28 December 2026, before any rule was tuned on them. */
function storeTable(rules: Run[], live: Run[]): string[] {
  const now = total(rules.map((r) => r.score));
  const ai = live.length ? total(live.map((r) => r.score)) : null;
  const rows: Array<[string, string, (t: typeof now) => string]> = [
    ["Project type", "100% (6/6)", (t) => pct([t.typeOk, t.n])],
    ["Gaps found", "94% (48/51)", (t) => pct(t.gaps)],
    ["Label accuracy", "85% (73/86)", (t) => pct(t.labels)],
    ["Features found", "69% (9/13)", (t) => pct(t.features)],
    ["Feature points that are real features", "60% (9/15)", (t) => pct(t.featurePrecision)],
    ["Budget read correctly", "60% (3/5)", (t) => pct(t.budget)],
    ["Date read correctly", "100% (2/2)", (t) => pct(t.date)],
  ];
  return [
    `| Measure | Rules, first run | Rules, now |${ai ? ` AI review (${live.length}), live |` : ""}`,
    `|---|---|---|${ai ? "---|" : ""}`,
    ...rows.map(([name, first, get]) => `| ${name} | **${first}** | ${get(now)} |${ai ? ` ${get(ai)} |` : ""}`),
    ...(ai ? [] : ["", "The AI review has not been measured on these six yet: that needs the live site to run this version. Nothing here is an estimate."]),
  ];
}

/** Scope risk on ten requests labelled before the rule was written (commit 472c4bb). */
function riskTable(scores: RiskScore[]): string[] {
  const n = (f: (s: RiskScore) => number) => scores.reduce((sum, s) => sum + f(s), 0);
  const right = n((s) => s.signs.filter((x) => (s.fixture.signs as string[]).includes(x)).length);
  const given = n((s) => s.signs.length);
  const labelled = n((s) => s.fixture.signs.length);
  return [
    "| Measure | First run | Now |",
    "|---|---|---|",
    `| Right level (low, medium or high) | **8 of 10** | ${n((s) => Number(s.level === s.fixture.level))} of ${scores.length} |`,
    `| Labelled warning signs found | **18 of 20** | ${right} of ${labelled} |`,
    `| Warning signs shown that were not labelled | **2** | ${given - right} |`,
    "",
    "| Request | Labelled | First run | Now |",
    "|---|---|---|---|",
    ...scores.map((s) => `| ${s.fixture.id} | ${s.fixture.level} | ${{ "R02": "medium", "R04": "low" }[s.fixture.id.slice(0, 3)] ?? s.fixture.level} | ${s.level} |`),
  ];
}

/** Topics the client handles or does not need. The first run was before the rule existed (commit 865e6d3). */
function ownedTable(runs: OwnedRun[]): string[] {
  const all = runs.flatMap((r) => r.scores);
  const n = (keep: (s: (typeof all)[number]) => boolean) => all.filter(keep).length;
  const settled = (lang: "en" | "hinglish") => (s: (typeof all)[number]) => s.settled && s.lang === lang;
  const of = (keep: (s: (typeof all)[number]) => boolean, ok: (s: (typeof all)[number]) => boolean) => `${n((s) => keep(s) && ok(s))} of ${n(keep)}`;
  return [
    "| Measure | First run, rules unchanged | Now |",
    "|---|---|---|",
    `| English: Confirmed as “Handled by the client” or “Not needed”, with the whole statement as the quote | **0 of 8** | ${of(settled("en"), (s) => s.labelOk)} |`,
    `| Hinglish: the same | **0 of 9** | ${of(settled("hinglish"), (s) => s.labelOk)} |`,
    `| Listed under Out of scope as “Not included” | **0 of 17** | ${of((s) => s.settled, (s) => s.outOk)} |`,
    `| Still asked about | **7 of 17** | ${of((s) => s.settled, (s) => s.asked)} |`,
    `| Only named, asked about or hedged (“SEO”, “basic SEO setup”, “maybe we will…”): stays Unclear and off that list | **10 of 10** | ${of((s) => !s.settled, (s) => s.labelOk && s.outOk)} |`,
  ];
}

async function main() {
  const fixtures = loadFixtures();
  if (process.argv.includes("--record")) {
    const provider = getProvider();
    if (!provider) {
      console.error("--record needs an AI provider: set GEMINI_API_KEY (or AI_PROVIDER=anthropic and ANTHROPIC_API_KEY).");
      process.exitCode = 1;
      return;
    }
    const done = await recordAll({ provider, fixtures: fixtures.filter((f) => !f.me), dir: LIVE_DIR, rpm: Number(process.env.EVAL_RPM) || undefined, log: console.log });
    console.log(`Saved ${done.saved}, already there ${done.skipped}, failed ${done.failed.length}, still to do ${done.remaining}.`);
    if (done.stopped) console.log(`Stopped: ${done.stopped} Run the same command later to resume.`);
    if (done.stopped || done.failed.length) process.exitCode = 1;
    return;
  }

  const rules = await Promise.all(fixtures.map((f) => runFixture(f, null)));
  const hand = await Promise.all(fixtures.flatMap((f) => (handWritten(f.id) ? [runFixture(f, handWritten(f.id))] : [])));
  const live = existsSync(LIVE_DIR) ? await Promise.all(readdirSync(LIVE_DIR).sort().map((d) => loadLive(path.join(LIVE_DIR, d), fixtures))) : [];
  const served = existsSync(SERVED_DIR) ? readdirSync(SERVED_DIR).sort().map((d) => loadServed(path.join(SERVED_DIR, d), fixtures)) : [];
  const liveRuns = [...live.flatMap((l) => l.runs.map((r) => r.run)), ...served.flatMap((s) => s.reviews.map((r) => r.run))];

  const fixtureThreads = loadThreads();
  const threads = await Promise.all(fixtureThreads.map(scoreThread));
  const late = new Set(fixtureThreads.filter((t) => t.holdout).map((t) => t.id));

  const batch = (id: string) => fixtureThreads.find((t) => t.id === id)?.batch;
  const inBatch = (b: string) => threads.filter((t) => batch(t.id) === b);
  const sizeOf = (b: string) => `${inBatch(b).length} conversations`;
  const nowOf = (b: string) => {
    const s = inBatch(b);
    const n = (f: (t: ThreadScore) => number) => s.reduce((sum, t) => sum + f(t), 0);
    return `${n((t) => t.matched.length)} of ${n((t) => t.expected.length)} / ${n((t) => t.alerts.length - t.matched.length)}`;
  };

  const owned = await Promise.all(loadOwned().map(scoreOwned));

  const all = [...rules, ...hand, ...liveRuns];
  const ungrounded = [...all, ...owned].reduce((n, r) => n + r.ungrounded, 0);
  const faults = all.flatMap((r) => r.questionFaults.map((f) => `${r.fixture.id}: ${f}`));
  const real = fixtures.filter((f) => f.source === "real-anonymised").length;
  const scores = (rs: Run[], keep: (f: Fixture) => boolean = () => true) => rs.filter((r) => keep(r.fixture)).map((r) => r.score);
  const downgraded = hand.reduce((n, r) => n + r.result.items.filter((i) => i.downgraded).length, 0);

  const aiRuns = [...hand, ...liveRuns];
  const lostFeatures = recallProblems(aiRuns, rules);
  const sameRequests = (runs: Run[]) => runs.map((a) => rules.find((r) => r.fixture.id === a.fixture.id)!);

  const md = [
    "# Evaluation results",
    "",
    `Generated by \`npm run eval\` on ${new Date().toISOString().slice(0, 10)}. ${fixtures.length} requests: ${fixtures.length - real} written for this project, ${real} real. How they are labelled: [tests/fixtures/README.md](../tests/fixtures/README.md).`,
    "",
    "## Rules that must never break",
    "",
    "| Check | Result | Target |",
    "|---|---|---|",
    `| Confirmed points whose quote is not in the text, over ${all.length + owned.length} reviews | **${ungrounded}** | 0 |`,
    `| Questions that read badly, repeat, run past 20 words or come in the wrong order | **${faults.length}** | 0 |`,
    `| Features the rules find that the AI review of the same request loses, over ${aiRuns.length} AI-mode reviews | **${lostFeatures.length}** | 0 |`,
    "",
    ...(liveRuns.length ? [`Features found in the ${liveRuns.length} live AI reviews: ${pct(total(scores(liveRuns)).features)}. By the rules alone, on the same requests: ${pct(total(scores(sameRequests(liveRuns))).features)}.`, ""] : []),
    `Features found in the ${hand.length} hand-written answers: ${pct(total(scores(hand)).features)}. By the rules alone: ${pct(total(scores(sameRequests(hand))).features)}. This checks the safety net, not the AI.`,
    "",
    "## Rule-based review",
    "",
    "The free review, with no AI. The rules were improved while looking at the first group. The second group was held back and only its totals were looked at, so it is the fairer number. It is not a blind test: the same person wrote those requests too.",
    "",
    ...metricsTable([
      ["Tuning set", scores(rules, (f) => !f.holdout)],
      ["Held back", scores(rules, (f) => Boolean(f.holdout))],
      ["All", scores(rules)],
    ]),
    "",
    "Payment terms, revision rounds and ownership joined every checklist on 28 December 2026. Clients hardly ever mention them, so the right answer is nearly always Missing. They have a row of their own, because counting them with the rest would lift every score. The AI reviews were asked again once these topics existed, on commit `3d7125d`.",
    "",
    "Since 28 December 2026 a budget without a currency (“50k”, “3 lakh”) counts as Unclear, in the app and in the hand labels: it could be rupees or dollars. Eight budgets were relabelled from Confirmed, and one that was not scored now is. Figures marked “first run” keep the labels they were scored with.",
    "",
    ...(live.length || !served.length ? liveReport(live, rules) : ["## AI review, from live answers", ""]),
    ...(served.length ? servedReport(served, rules) : []),
    "## Online stores",
    "",
    "Six requests for online stores (49 to 54): two in Hinglish, one email and one WhatsApp thread among them. They were written and labelled before the Online store type was built, by the same person who then built it. **The first run is the fair number.** Its misses were then fixed, so “now” is not a blind result. Two of the budget labels were wrong at the first run: a single figure had no minimum, and “1.5 lakh” was given a currency the client never named. They are corrected, and the first-run column is left as it was recorded.",
    "",
    ...storeTable(rules.filter((r) => /^(?:49|5[0-4])-/.test(r.fixture.id)), liveRuns.filter((r) => /^(?:49|5[0-4])-/.test(r.fixture.id))),
    "",
    "Three older requests that ask for a shop (07, 31 and 48) were labelled “website” until this type existed. They now have the store’s topics.",
    "",
    "## Scope alerts",
    "",
    `${threads.length} written conversations. Each brief is agreed part-way, and the later messages are checked by the rules alone.`,
    "",
    ...scopeTable([
      ["Written before the rules", threads.filter((t) => !late.has(t.id) && !batch(t.id))],
      ["Written after", threads.filter((t) => late.has(t.id))],
      ["Additions asked as requests", threads.filter((t) => batch(t.id) && batch(t.id) !== "hinglish")],
      ["Removals in Hinglish", inBatch("hinglish")],
    ]),
    "",
    "The second group was written after the rules, to test them on conversations they were not made for. **On its first run, 5 of its 8 changes were right and there was one false alarm** (“I’ll sign by 3 March” read as a new deadline). Those misses were then fixed, so the table shows the rules after that. Expect a new conversation to do more like the first run than like the table.",
    "",
    "The third group came after a user reported that “Could we also add online cake ordering?” raised no alert. It is that message and two sets of new conversations. Set A was written before the rules were touched, set B after they were finished the first time. **The first run is the fair number.** The misses it showed were then fixed, so “now” is not a blind result, and there is none for the rules as they are now.",
    "",
    "| Changes found / false alarms | Old rules | First run of the new rules | Now |",
    "|---|---|---|---|",
    `| Set A: ${sizeOf("asked")} | 4 of 11 / 0 | **9 of 11 / 2** | ${nowOf("asked")} |`,
    `| Set B: ${sizeOf("fresh")} | 6 of 9 / 3 | **8 of 9 / 6** | ${nowOf("fresh")} |`,
    "",
    "Still missed: “parents need a way to report absences”, because the agreed brief already has “view reports” and the two look alike to the rules.",
    "",
    "The fourth group came after a removal in Hinglish (“admin panel ki zarurat nahi hai”) raised no alert on the live site. It is that message, four more with removals, and one that only mentions agreed features. All six were written and labelled in commit `a4db34d`, and run once before the rule was changed. That first run is the fair number; “now” is not a blind result.",
    "",
    "| Removals in Hinglish: 6 conversations | First run, rules unchanged | Now |",
    "|---|---|---|",
    `| Changes found / false alarms | **3 of 10 / 1** | ${nowOf("hinglish")} |`,
    `| Removals found | **0 of 6** | ${inBatch("hinglish").reduce((n, t) => n + t.matched.filter((m) => m.alert.type === "removed").length, 0)} of ${inBatch("hinglish").reduce((n, t) => n + t.expected.filter((c) => c.type === "removed").length, 0)} |`,
    "",
    "## What the client handles",
    "",
    `${owned.length} requests about SEO, maintenance, hosting and content. In twelve the client says that they do it themselves (“We will handle SEO ourselves”, “hosting hum khud dekh lenge”) or that it is not needed; in four these topics are only named. They were labelled in commit \`865e6d3\`, before the rule was written, by the person who then wrote it. They are not part of the ${fixtures.length} requests above, so they do not lift those scores.`,
    "",
    ...ownedTable(owned),
    "",
    "All of them passing says that the rule does what it was made for, not how often it will meet wording it does not know. Then the topic stays Unclear, as before.",
    "",
    "## Scope risk",
    "",
    "Ten requests, labelled with a level and their warning signs in commit `472c4bb`, before the rule existed. The same person wrote the labels and the rule, and ten is few: this shows that the rule does what it says, not that it predicts trouble.",
    "",
    ...riskTable(await Promise.all(loadRisk().map(scoreRisk))),
    "",
    "What the first run got wrong: R04 lists what “residents” can do, a word the feature rules did not know (fixed for every review). R02 lists its features in Hinglish, where the rules still miss “chat” and “reels”, so the low budget is not noticed (not fixed). The two extra signs were right by the definition: R01 and R08 do have more Unclear points than Confirmed ones, and the labels had missed it. Those two labels are corrected, and the first-run column is left as it was.",
    "",
    "The amounts that count as a low budget (`lib/risk-config.ts`) are the author's own judgement, not taken from data.",
    "",
    "## Guards, tested with hand-written answers",
    "",
    `${hand.length} answers in \`tests/fixtures/recorded/\` were **written by hand** in the shape a model must return. No model produced them, so they say nothing about how good the AI is. They test the code around it: request 09 obeys a prompt injection, request 13 invents facts with false quotes, and request 47 drops a word from a quote and calls two stated features Missing. The quote check moved ${downgraded} invented or unsupported Confirmed points down to Unclear.`,
    "",
    "## Limits of these numbers",
    "",
    "- The requests and their labels were written by the author of the app. Labels from strangers, and real client messages, would be a harder test.",
    "- Topics that two careful people could label differently are left out (`notScored`), which flatters every score a little.",
    "- The held-back requests are a fair test of the rules, less so of the AI review: its mistakes on all requests were looked at before the main goal was fixed on 26 December 2026.",
    "- An invented fact that really is in the text, such as an injected “budget £50,000”, passes the quote check. The defences there are the prompt, the rule that skips orders to an AI, and the person reading the review.",
    "",
  ];
  writeFileSync(DOC, md.join("\n"));
  const [found, of] = total(scores(liveRuns)).features;
  const summary: EvalSummary = { written: fixtures.length - real, real, confirmedWithoutQuote: ungrounded, aiReviewed: new Set(liveRuns.map((r) => r.fixture.id)).size, aiFeatures: { found, of } };
  writeFileSync(SUMMARY, `${JSON.stringify(summary, null, 2)}\n`);

  console.log(md.slice(md.indexOf("## Rule-based review"), md.indexOf("## Guards, tested with hand-written answers")).join("\n"));
  console.log(`Confirmed without a matching quote: ${ungrounded}. Question faults: ${faults.length}. Features lost by the AI review: ${lostFeatures.length}.`);
  for (const f of [...faults, ...lostFeatures]) console.log(`  ${f}`);
  const wrongQuote = threads.flatMap((t) => t.alerts.filter((a) => !fixtureThreads.find((f) => f.id === t.id)!.text.replace(/\n>+ ?/g, "\n").includes(a.quote))).length;
  if (ungrounded || faults.length || lostFeatures.length || wrongQuote) process.exitCode = 1;
}

void main();
