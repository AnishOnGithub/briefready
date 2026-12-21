import { buildSummary } from "./brief";
import { findField } from "./checklists";
import { mergeChecklist } from "./merge";
import { resolveProjectType } from "./project-type";
import { buildQuestions } from "./questions";
import { verifyQuotes } from "./quote-check";
import { factItems, rulesOnlyItems, runRules, vagueItems, type RuleOutput } from "./rules";
import { AnalysisResultSchema } from "./schemas";
import type { AnalysisResult, ClientQuestion, Mode, ModelOutput, ProjectType, ReviewItem, Sources } from "./types";

/**
 * The analysis pipeline, shared by the API route and the eval script:
 *   rule layer -> (model output) -> quote check -> rule safety net -> checklist merge -> questions
 * It is pure: give it the texts, the rule output and (optionally) a validated model output.
 */

const safeId = (ref: string) => ref.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "x";

/** Turn validated model output into review items and questions with our own ids. */
export function fromModelOutput(
  out: ModelOutput,
  type: ProjectType,
  hasReply: boolean,
): { items: ReviewItem[]; questions: ClientQuestion[] } {
  const refToId = new Map<string, string>();
  const items: ReviewItem[] = [];
  out.items.forEach((m, idx) => {
    let id = `m-${safeId(m.ref)}`;
    if (items.some((i) => i.id === id)) id = `${id}-${idx}`;
    refToId.set(m.ref, id);
    const text = m.text.trim().slice(0, 400) || (m.quote ?? "").slice(0, 400);
    if (!text) return;
    items.push({
      id,
      category: m.category,
      label: m.label,
      text,
      quote: m.label === "missing" ? undefined : (m.quote ?? undefined)?.slice(0, 400),
      reason: m.reason?.trim() ? m.reason.trim().slice(0, 300) : undefined,
      source: "model",
      origin: hasReply && m.from === "reply" ? "reply" : "request",
      checklistField: findField(type, m.checklistField ?? undefined)?.key,
    });
  });
  const questions: ClientQuestion[] = out.questions.map((q, i) => ({
    id: `mq${i + 1}`,
    priority: q.priority,
    text: q.text.trim().slice(0, 300),
    resolves: q.resolves.map((r) => refToId.get(r)).filter((x): x is string => Boolean(x)),
  }));
  return { items, questions };
}

export interface BuildInput {
  sources: Sources;
  rules: RuleOutput;
  mode: Mode;
  modelOutput?: ModelOutput | null;
  override?: ProjectType;
  model?: string;
  startedAt: number;
  now?: () => number;
  notice?: string;
  redacted?: boolean;
}

export function buildResult(input: BuildInput): AnalysisResult {
  const { sources, rules, modelOutput } = input;
  const type = resolveProjectType(rules.projectType, modelOutput?.projectType, input.override);

  let items: ReviewItem[];
  let modelQuestions: ClientQuestion[] = [];
  let verifiedQuotes = 0;
  let totalQuotes = 0;

  if (modelOutput) {
    const converted = fromModelOutput(modelOutput, type, Boolean(sources.reply));
    modelQuestions = converted.questions;
    const checked = verifyQuotes(converted.items, sources);
    // Safety net: stated dates/amounts and vague words the model did not cover.
    const extras = [...factItems(sources.request, rules, checked.items), ...vagueItems(rules.vague, checked.items)];
    const extrasChecked = verifyQuotes(extras, sources);
    items = [...checked.items, ...extrasChecked.items];
    verifiedQuotes = checked.verifiedQuotes + extrasChecked.verifiedQuotes;
    totalQuotes = checked.totalQuotes + extrasChecked.totalQuotes;
  } else {
    const checked = verifyQuotes(rulesOnlyItems(sources.request, rules, type), sources);
    items = checked.items;
    verifiedQuotes = checked.verifiedQuotes;
    totalQuotes = checked.totalQuotes;
  }

  // The client's reply: its stated dates and amounts, by rule, in every mode.
  // (In full mode the model reads the reply too; this only adds what it missed.)
  if (sources.reply) {
    const replyRules = runRules(sources.reply, new Date(input.startedAt));
    const replyFacts = verifyQuotes(factItems(sources.reply, replyRules, items, "reply"), sources);
    // A reply that states a date or amount means that topic is no longer Missing,
    // and a firm one settles the earlier "vague timing/budget" point it answers.
    const answered = new Set(replyFacts.items.map((i) => i.checklistField));
    const settled = new Set(replyFacts.items.filter((i) => i.label === "confirmed").map((i) => i.checklistField));
    items = items.filter((i) => {
      if (!i.checklistField || (i.origin ?? "request") !== "request") return true;
      if (i.label === "missing" && answered.has(i.checklistField)) return false;
      if (i.label === "unclear" && settled.has(i.checklistField)) return false;
      return true;
    });
    items = [...items, ...replyFacts.items];
    verifiedQuotes += replyFacts.verifiedQuotes;
    totalQuotes += replyFacts.totalQuotes;
  }

  items = mergeChecklist(items, type);
  const questions = buildQuestions(items, type, modelQuestions);
  const now = input.now ?? Date.now;

  const result: AnalysisResult = {
    projectType: type,
    summary: buildSummary(items, type),
    items,
    questions,
    vagueTerms: rules.vague.map((v) => ({ term: v.term, span: v.span, why: v.why })),
    meta: {
      mode: input.mode,
      model: input.model,
      verifiedQuotes,
      totalQuotes,
      ms: Math.max(0, now() - input.startedAt),
      notice: input.notice,
      redacted: input.redacted || undefined,
    },
  };
  // Final guard: the server never returns something the client schema would reject.
  return AnalysisResultSchema.parse(result);
}

export { runRules };
