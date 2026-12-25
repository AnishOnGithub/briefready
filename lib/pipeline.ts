import { buildSummary } from "./brief";
import { isSingleAnswer } from "./carry-over";
import { findField } from "./checklists";
import { flagItems } from "./confidence";
import { assignStableIds } from "./ids";
import { mergeChecklist } from "./merge";
import { applyTimeline } from "./timeline";
import { resolveProjectType } from "./project-type";
import { buildQuestions } from "./questions";
import { verifyQuotes } from "./quote-check";
import { factItems, rulesOnlyItems, runRules, vagueItems, type RuleOutput } from "./rules";
import { AnalysisResultSchema, MAX_ITEMS, MAX_VAGUE_TERMS } from "./schemas";
import type { AnalysisResult, ClientQuestion, Fallback, Mode, ModelOutput, ProjectType, ReviewItem, Sources } from "./types";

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

/** Keep the review readable and within its limit: what is missing always stays, the last extras go. */
function capItems(items: ReviewItem[]): ReviewItem[] {
  let extra = items.length - MAX_ITEMS;
  if (extra <= 0) return items;
  return items.reduceRight<ReviewItem[]>((kept, i) => (i.label !== "missing" && extra-- > 0 ? kept : [i, ...kept]), []);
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
  fallback?: Fallback;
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
  const modelQuotes = new Map<string, string>();

  if (modelOutput) {
    const converted = fromModelOutput(modelOutput, type, Boolean(sources.reply));
    modelQuestions = converted.questions;
    const checked = verifyQuotes(converted.items, sources);
    for (const i of converted.items) if (i.quote) modelQuotes.set(i.id, i.quote);
    // Safety net: stated dates/amounts and vague words the model did not cover.
    const extras = [...factItems(sources.request, rules, checked.items), ...vagueItems(sources.request, rules.vague, type, checked.items)];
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

  if (sources.ranges) items = applyTimeline(items, sources.ranges, sources.request);

  // The client's reply. When the model read it, the rules only add stated dates and amounts it missed.
  // Without the model, every parser reads the reply: amounts, dates, features, platforms and pages.
  if (sources.reply) {
    const replyRules = runRules(sources.reply, new Date(input.startedAt));
    const readByModel = Boolean(modelOutput);
    const missingNow = new Set(items.filter((i) => i.label === "missing").map((i) => i.checklistField));
    const covered = new Set(items.filter((i) => i.label !== "missing").map((i) => i.checklistField));
    const found = readByModel
      ? factItems(sources.reply, replyRules, items, "reply")
      : rulesOnlyItems(sources.reply, replyRules, type, "reply").filter(
          // A topic the reply only mentions in passing is news only if nothing else covers it.
          (i) => i.label === "confirmed" || i.feature || isSingleAnswer(i.checklistField) || missingNow.has(i.checklistField) || !covered.has(i.checklistField),
        );
    const reply = verifyQuotes(found, sources);
    // A reply about a topic means it is no longer Missing, and a firm answer settles the
    // earlier Unclear point it answers.
    const answered = new Set(reply.items.map((i) => i.checklistField));
    const firm = reply.items.filter((i) => i.label === "confirmed");
    const settles = (i: ReviewItem) => firm.some((f) => f.checklistField === i.checklistField && (isSingleAnswer(i.checklistField) || (i.feature !== undefined && f.feature === i.feature)));
    items = items.filter((i) => {
      if (!i.checklistField || (i.origin ?? "request") !== "request") return true;
      if (i.label === "missing" && answered.has(i.checklistField)) return false;
      return !(i.label === "unclear" && settles(i));
    });
    items = [...items, ...reply.items];
    verifiedQuotes += reply.verifiedQuotes;
    totalQuotes += reply.totalQuotes;
  }

  const stable = assignStableIds(items);
  modelQuestions = modelQuestions.map((q) => ({ ...q, resolves: q.resolves.flatMap((id) => stable.idMap.get(id) ?? []) }));
  items = capItems(mergeChecklist(stable.items, type));
  if (modelOutput) items = flagItems({ items, sources, rules, type, modelQuotes: new Map([...modelQuotes].map(([id, q]) => [stable.idMap.get(id) ?? id, q])) });
  const questions = buildQuestions(items, type, modelQuestions);
  const now = input.now ?? Date.now;

  const result: AnalysisResult = {
    projectType: type,
    summary: buildSummary(items, type),
    items,
    questions,
    vagueTerms: rules.vague.slice(0, MAX_VAGUE_TERMS).map((v) => ({ term: v.term, span: v.span, why: v.why })),
    meta: {
      mode: input.mode,
      model: input.model,
      verifiedQuotes,
      totalQuotes,
      ms: Math.max(0, now() - input.startedAt),
      fallback: input.fallback,
      notice: input.notice,
      redacted: input.redacted || undefined,
    },
  };
  // Final guard: the server never returns something the client schema would reject.
  return AnalysisResultSchema.parse(result);
}

export { runRules };
