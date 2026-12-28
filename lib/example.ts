import { buildResult, runRules } from "./pipeline";
import { isOpen } from "./questions";
import { EXAMPLE_REQUEST } from "./samples";
import type { Label } from "./types";

/** The example beside the headline: what the rules say about it, never written by hand. */
export interface Example {
  text: string;
  /** Sentences, each with its highlighted phrases in reading order. */
  lines: { text: string; marks: { start: number; end: number; label: Label; tag: string }[] }[];
  /** A few of the topics found missing, in the order of the review. */
  missing: string[];
  question: string;
}

/** Short names for topics, for one line of small print. Only topics the review reports are shown. */
const SHORT: Record<string, string> = { pages: "pages", content_owner: "content", hosting_domain: "hosting", purpose: "goal", features: "features", acceptance: "how it is signed off", maintenance: "maintenance", budget: "budget", deadline: "date" };
const FIRST = ["pages", "content_owner", "hosting_domain"];

/** "A festival, not a date: Diwali is next around…" → "a festival, not a date" */
const gist = (reason: string) => {
  const short = reason.split(/: |\. /)[0].replace(/'([^']+)'/g, "‘$1’");
  return short.charAt(0).toLowerCase() + short.slice(1);
};

export function buildExample(text = EXAMPLE_REQUEST, now = Date.now()): Example {
  const { items, questions } = buildResult({ sources: { request: text }, rules: runRules(text), mode: "rules_only", startedAt: now });
  const marks = items
    .filter((i) => i.span && i.label !== "missing")
    .map((i) => ({ start: i.span!.start, end: i.span!.end, label: i.label, tag: i.label === "unclear" ? `Unclear: ${gist(i.reason ?? "ask what is meant")}` : "Confirmed", id: i.id }))
    .sort((a, b) => a.start - b.start);

  const lines: Example["lines"] = [];
  for (const m of text.matchAll(/[^.!?]+[.!?]+\s*/g)) {
    const at = m.index;
    const inside = marks.filter((x) => x.start >= at && x.end <= at + m[0].length);
    const line = { text: m[0], marks: inside.map(({ start, end, label, tag }) => ({ start: start - at, end: end - at, label, tag })) };
    // A greeting shares a line with what follows it.
    const last = lines.at(-1);
    if (last && last.marks.length === 0) {
      const shift = last.text.length;
      lines[lines.length - 1] = { text: last.text + line.text, marks: line.marks.map((x) => ({ ...x, start: x.start + shift, end: x.end + shift })) };
    } else lines.push(line);
  }

  const open = items.filter((i) => i.label === "missing" && i.checklistField && SHORT[i.checklistField]).map((i) => i.checklistField!);
  const missing = [...FIRST.filter((f) => open.includes(f)), ...open.filter((f) => !FIRST.includes(f))].slice(0, 3).map((f) => SHORT[f]);
  // The question about the last vague figure or date: the one that shows what the highlights are for.
  const vague = items.filter((i) => isOpen(i) && i.span).map((i) => i.id);
  const ask = questions.find((q) => q.resolves.some((id) => vague.includes(id) && items.find((i) => i.id === id)?.checklistField === "budget")) ?? questions.find((q) => q.resolves.some((id) => vague.includes(id))) ?? questions[0];
  return { text, lines, missing, question: ask?.text ?? "" };
}
