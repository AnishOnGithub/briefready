import { buildSummary } from "./brief";
import { isSingleAnswer } from "./carry-over";
import { findField } from "./checklists";
import { withClientOwned, withNamedOnly, type Said } from "./client-owned";
import { flagItems } from "./confidence";
import { withCurrencyCheck, withRealBudgets } from "./currency";
import { markAssumedYear } from "./dates";
import { MAX_SUGGESTIONS } from "./exclusions";
import { hasLooseHinglish } from "./hinglish";
import { assignStableIds } from "./ids";
import { onlyNamesProject } from "./main-goal";
import { mergeChecklist } from "./merge";
import { applyReplies, applyTimeline, NEXT_REPLY } from "./timeline";
import { resolveProjectType } from "./project-type";
import { buildQuestions } from "./questions";
import { verifyQuotes } from "./quote-check";
import { maskAiOrders, rulesOnlyItems, runRules, topicEvidence, withDateReasons, type RuleOutput } from "./rules";
import { missedByModel, withFullerQuotes } from "./safety-net";
import { AnalysisResultSchema, MAX_ITEMS, MAX_VAGUE_TERMS, ScopeSuggestionSchema } from "./schemas";
import type { AnalysisResult, ClientQuestion, Fallback, Mode, ModelOutput, ProjectType, ReviewItem, ScopeSuggestion, Sources } from "./types";

/**
 * The analysis pipeline, shared by the API route and the eval script:
 *   rule layer -> (model output) -> quote check -> rule safety net -> checklist merge -> questions
 * It is pure: give it the texts, the rule output and (optionally) a validated model output.
 */

const safeId = (ref: string) => ref.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "x";

/**
 * "Payment gateway" says that customers pay online, not how: it stays a feature, and the provider stays
 * open. The same goes for a shop's products and platform, which decide its price.
 */
const PRICED_BY_NAME = new Set(["products", "platform", "payment_methods"]);
function answersTopic(type: ProjectType, field: string | undefined, m: { label: string; quote: string | null }): boolean {
  if (m.label === "missing" || !field || type !== "online_store" || !PRICED_BY_NAME.has(field)) return true;
  return findField(type, field)!.match.test(m.quote ?? "");
}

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
    const text = m.text.trim().replace(/^an? ek (?=(.))/i, (_, c) => (/[aeiou]/i.test(c) ? "An " : "A ")).slice(0, 400) || (m.quote ?? "").slice(0, 400);
    if (!text) return;
    const field = findField(type, m.checklistField ?? undefined)?.key;
    items.push({
      id,
      category: m.category,
      label: m.label,
      text,
      quote: m.label === "missing" ? undefined : (m.quote ?? undefined)?.slice(0, 400),
      reason: m.reason?.trim() ? m.reason.trim().slice(0, 300) : undefined,
      source: "model",
      origin: hasReply && m.from === "reply" ? "reply" : "request",
      // What to build is still a point of its own; the main goal stays open.
      checklistField: !answersTopic(type, field, m) ? undefined : field === "purpose" && m.label !== "missing" && onlyNamesProject({ text, quote: m.quote }) ? undefined : field,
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

/** What the AI thinks clients may assume. Anything malformed is dropped: the review does not depend on it. */
function suggestionsOf(out: ModelOutput | null | undefined): ScopeSuggestion[] | undefined {
  const good = (out?.notIncluded ?? []).flatMap((s) => {
    const parsed = ScopeSuggestionSchema.safeParse({ text: s.text, reason: s.reason });
    return parsed.success && !hasLooseHinglish(parsed.data.text) ? [parsed.data] : [];
  });
  return good.length > 0 ? good.slice(0, MAX_SUGGESTIONS) : undefined;
}

/** Keep the review readable and within its limit: what is missing always stays, the last extras go. */
function capItems(items: ReviewItem[]): ReviewItem[] {
  let extra = items.length - MAX_ITEMS;
  if (extra <= 0) return items;
  return items.reduceRight<ReviewItem[]>((kept, i) => (i.label !== "missing" && extra-- > 0 ? kept : [i, ...kept]), []);
}

/** The client's texts in the order they were written: the messages or the request, then each reply. */
function saidBy({ request, ranges, reply }: Sources): Said[] {
  const first = (ranges ?? [{ start: 0, end: request.length }]).map((r) => ({ text: maskAiOrders(request.slice(r.start, r.end)), at: r.start, origin: "request" as const }));
  let at = 0;
  const replies = (reply ?? "").split(NEXT_REPLY).map((text) => {
    const said = { text: maskAiOrders(text), at, origin: "reply" as const };
    at += text.length + NEXT_REPLY.length;
    return said;
  });
  return [...first, ...replies];
}
/** The quote check for these points alone: the others have had theirs. */
const verifyOwned = (items: ReviewItem[], sources: Sources) =>
  items.flatMap((i) => {
    if (!i.owned) return [i];
    const text = i.origin === "reply" ? sources.reply : sources.request;
    const messageId = i.origin === "reply" ? undefined : sources.ranges?.find((r) => i.span!.start >= r.start && i.span!.end <= r.end)?.id;
    return text?.slice(i.span!.start, i.span!.end) === i.quote ? [{ ...i, quoteVerified: true, ...(messageId ? { messageId } : {}) }] : [];
  });

export interface BuildInput {
  sources: Sources;
  /** What the freelancer wrote in between. Never evidence, but "what is your budget in rupees?" names the currency. */
  context?: string;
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
    const verified = verifyQuotes(withRealBudgets(converted.items), sources);
    const checked = { ...verified, items: withFullerQuotes(sources.request, rules, type, verified.items) };
    for (const i of converted.items) if (i.quote) modelQuotes.set(i.id, i.quote);
    // Safety net: everything the rules found that the model did not cover, so an AI review never
    // holds less than the rule-based one. It also takes the place of a wrong "Missing".
    const extrasChecked = verifyQuotes(missedByModel(sources.request, rules, type, checked.items), sources);
    const found = new Set(extrasChecked.items.map((i) => i.checklistField));
    items = [...withDateReasons(checked.items, rules.dates).filter((i) => !(i.label === "missing" && i.checklistField && found.has(i.checklistField))), ...extrasChecked.items];
    verifiedQuotes = checked.verifiedQuotes + extrasChecked.verifiedQuotes;
    totalQuotes = checked.totalQuotes + extrasChecked.totalQuotes;
  } else {
    const checked = verifyQuotes(rulesOnlyItems(sources.request, rules, type), sources);
    items = checked.items;
    verifiedQuotes = checked.verifiedQuotes;
    totalQuotes = checked.totalQuotes;
  }

  if (sources.ranges) items = applyTimeline(items, sources.ranges, sources.request);

  // The client's reply. Every parser reads it: amounts, dates, features, platforms and pages.
  // When the model read it too, the rules only add what it missed.
  if (sources.reply) {
    const replyRules = runRules(sources.reply, new Date(input.startedAt));
    items = withDateReasons(items, replyRules.dates, "reply");
    const missingNow = new Set(items.filter((i) => i.label === "missing").map((i) => i.checklistField));
    const covered = new Set(items.filter((i) => i.label !== "missing").map((i) => i.checklistField));
    const said = (modelOutput ? missedByModel(sources.reply, replyRules, type, items, "reply") : rulesOnlyItems(sources.reply, replyRules, type, "reply")).filter(
      // A topic the reply only mentions in passing is news only if nothing else covers it.
      (i) => i.label === "confirmed" || i.feature || isSingleAnswer(i.checklistField) || missingNow.has(i.checklistField) || !covered.has(i.checklistField),
    );
    const reply = verifyQuotes(said, sources);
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
    items = applyReplies([...items, ...reply.items], sources.reply);
    verifiedQuotes += reply.verifiedQuotes;
    totalQuotes += reply.totalQuotes;
  }

  if (modelOutput) items = withNamedOnly(items, type, (field, i) => Boolean(topicEvidence(maskAiOrders((i.origin === "reply" ? sources.reply : sources.request) ?? ""), field)));

  // "We will handle SEO ourselves" settles SEO, also when the AI read it as open.
  const settled = verifyOwned(withClientOwned(items, saidBy(sources), type), sources);
  const counted = (list: ReviewItem[], ok: boolean) => list.filter((i) => i.label !== "missing" && i.quote && (!ok || i.quoteVerified !== false)).length;
  verifiedQuotes += counted(settled, true) - counted(items, true);
  totalQuotes += counted(settled, false) - counted(items, false);
  items = settled;

  const allText = [sources.request, sources.reply, input.context].filter(Boolean).join("\n");
  items = withCurrencyCheck(items, allText).map((i) => ({ ...i, text: markAssumedYear(i.text, i.quote) }));
  const stable = assignStableIds(items);
  modelQuestions = modelQuestions.map((q) => ({ ...q, resolves: q.resolves.flatMap((id) => stable.idMap.get(id) ?? []) }));
  items = capItems(mergeChecklist(stable.items, type));
  const modelMissing = new Set(modelOutput?.items.flatMap((m) => (m.label === "missing" && m.checklistField ? [m.checklistField] : [])));
  if (modelOutput) items = flagItems({ items, sources, allText, modelMissing, rules, type, modelQuotes: new Map([...modelQuotes].map(([id, q]) => [stable.idMap.get(id) ?? id, q])) });
  const questions = buildQuestions(items, type, modelQuestions);
  const now = input.now ?? Date.now;

  const result: AnalysisResult = {
    projectType: type,
    summary: buildSummary(items, type),
    items,
    questions,
    vagueTerms: rules.vague.slice(0, MAX_VAGUE_TERMS).map((v) => ({ term: v.term, span: v.span, why: v.why })),
    suggestions: suggestionsOf(modelOutput),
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
