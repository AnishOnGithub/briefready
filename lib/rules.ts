import { getChecklist } from "./checklists";
import { deadlinePhrase, extractDates, type DateHit } from "./dates";
import { detectProjectType, type ProjectTypeGuess } from "./project-type";
import { detectVagueTerms, type VagueHit } from "./vague-terms";
import type { ProjectType, ReviewItem, Span } from "./types";

/**
 * The rule layer. Runs first, always, with no network. Its output is used three ways:
 * hints for the model, a safety net in full mode (vague words the model did not flag),
 * and the whole review in rules_only mode.
 */
export interface RuleOutput {
  vague: VagueHit[];
  dates: DateHit[];
  budgets: BudgetHit[];
  projectType: ProjectTypeGuess;
}

export interface BudgetHit {
  text: string;
  span: Span;
  approximate: boolean;
}

const MONEY =
  /(?:(?:£|\$|€|USD|GBP|EUR|AUD|CAD|INR|₹)\s?\d[\d,]*(?:\.\d+)?\s?(?:k|K|m|M)?\b)|(?:\b\d[\d,]*(?:\.\d+)?\s?(?:k|K)?\s?(?:pounds|dollars|euros|rupees|usd|gbp|eur)\b)/g;
const APPROX_BEFORE = /\b(around|roughly|approximately|about|up to|max(imum)?|under|less than|no more than|between|circa|~)\s*$/i;

export function extractBudgets(text: string): BudgetHit[] {
  const out: BudgetHit[] = [];
  for (const m of text.matchAll(MONEY)) {
    const start = m.index!;
    let end = start + m[0].length;
    // Include a range like "£5k–£8k" or "£5,000 to £8,000" as one hit.
    const after = text.slice(end).match(/^\s?(?:-|–|to)\s?(?:£|\$|€)?\s?\d[\d,]*(?:\.\d+)?\s?(?:k|K)?/);
    if (after) end += after[0].length;
    const before = text.slice(Math.max(0, start - 18), start);
    const approxWord = before.match(APPROX_BEFORE);
    const s = approxWord ? start - approxWord[0].length : start;
    out.push({ text: text.slice(s, end), span: { start: s, end }, approximate: Boolean(approxWord) || Boolean(after) || /-?ish\b/i.test(text.slice(end, end + 4)) });
  }
  return out;
}

export function runRules(text: string, reference: Date = new Date()): RuleOutput {
  return {
    vague: detectVagueTerms(text),
    dates: extractDates(text, reference),
    budgets: extractBudgets(text),
    projectType: detectProjectType(text),
  };
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const VAGUE_TEXT: Record<string, (t: string) => string> = {
  speed: (t) => `Timing described only as "${t}"`,
  style: (t) => `Look and feel described as "${t}"`,
  quality: (t) => `Quality described as "${t}"`,
  quantity: (t) => `Amount described as "${t}"`,
  hedge: (t) => `Scope hedged with "${t}"`,
  money: (t) => `Budget described as "${t}"`,
  approx: (t) => `Figure given as "${t}…"`,
};

/** Vague-term hits as Unclear items. Skips spans an existing Unclear item already explains. */
export function vagueItems(vague: VagueHit[], existing: ReviewItem[] = []): ReviewItem[] {
  return vague
    .filter((v) => v.groupId !== "approx") // approximate figures are handled with the budget
    .filter((v) => !existing.some((e) => e.label === "unclear" && e.span && (e.origin ?? "request") === "request" && overlaps(e.span, v.span)))
    .map((v) => ({
      id: `r-vague-${v.span.start}`,
      category: v.category,
      label: "unclear" as const,
      text: VAGUE_TEXT[v.groupId]?.(v.term.toLowerCase()) ?? `"${v.term}" is vague`,
      quote: v.term,
      span: v.span,
      reason: cap(v.why),
      source: "rules" as const,
      checklistField: v.groupId === "speed" ? "deadline" : v.groupId === "money" ? "budget" : undefined,
    }));
}

/** Stated dates and amounts as items. Skips anything the model already covered. */
export function factItems(text: string, rules: RuleOutput, existing: ReviewItem[] = [], origin: "request" | "reply" = "request"): ReviewItem[] {
  const covered = (span: Span) => existing.some((e) => e.span && (e.origin ?? "request") === origin && overlaps(e.span, span));
  const prefix = origin === "reply" ? "r-reply" : "r";
  const from = origin === "reply" ? { origin } : {};
  const items: ReviewItem[] = [];

  for (const d of rules.dates) {
    const { quote, span } = deadlinePhrase(text, d);
    if (covered(span)) continue;
    const firm = d.specific && !d.relative;
    items.push({
      id: `${prefix}-date-${span.start}`,
      ...from,
      category: "timeline",
      label: firm ? "confirmed" : "unclear",
      text: firm ? quote.charAt(0).toUpperCase() + quote.slice(1) : `Timing given as "${quote}"`,
      quote,
      span,
      reason: firm ? undefined : "Relative or partial date: confirm the exact calendar date",
      source: "rules",
      checklistField: "deadline",
    });
  }

  for (const b of rules.budgets) {
    if (covered(b.span)) continue;
    items.push({
      id: `${prefix}-budget-${b.span.start}`,
      ...from,
      category: "budget",
      label: b.approximate ? "unclear" : "confirmed",
      text: b.approximate ? `Budget given only as “${b.text.trim()}”` : `Budget: ${b.text}`,
      quote: b.text,
      span: b.span,
      reason: b.approximate ? "The figure is approximate or a range: confirm whether it is a firm limit" : undefined,
      source: "rules",
      checklistField: "budget",
    });
  }
  return items;
}

const DELIVERABLE_WORDS: Record<ProjectType, RegExp | null> = {
  website: /\b(landing page|web ?sites?)\b/i,
  mobile_app: /\b((ios|android|mobile)( and (ios|android))? apps?|apps?)\b/i,
  web_app: /\b(web ?apps?|portal|dashboard|platform|system)\b/i,
  design_branding: /\b(logo|branding|brand identity|packaging( design)?)\b/i,
  content: /\b(blog posts?|articles?|copywriting|newsletters?)\b/i,
  other: null,
};

/**
 * rules_only mode: build the whole review without the model.
 * Confirmed only where the text states it (a date, an amount, the main deliverable word).
 * Checklist topics the text mentions become Unclear ("mentioned, not analysed") rather than
 * Missing, so the rule-based review never claims something is absent when it is not.
 */
export function rulesOnlyItems(text: string, rules: RuleOutput, type: ProjectType): ReviewItem[] {
  const items: ReviewItem[] = [];
  const contactSpans = [...text.matchAll(/[^\s@]+@[^\s@]+|https?:\/\/\S+|www\.\S+/gi)].map((m) => ({ start: m.index, end: m.index + m[0].length }));

  const dw = DELIVERABLE_WORDS[type];
  const dm = dw ? dw.exec(text) : null;
  if (dm) {
    items.push({
      id: "r-deliverable",
      category: "deliverables",
      label: "confirmed",
      text: `Project: ${dm[0].toLowerCase()}`,
      quote: dm[0],
      span: { start: dm.index, end: dm.index + dm[0].length },
      source: "rules",
    });
  }

  items.push(...factItems(text, rules));
  items.push(...vagueItems(rules.vague, items));

  const skip = new Set(["deadline", "budget", "purpose"]);
  for (const field of getChecklist(type)) {
    if (skip.has(field.key)) continue;
    if (items.some((i) => i.checklistField === field.key)) continue;
    const re = new RegExp(field.match.source, field.match.flags.replace("g", ""));
    const m = re.exec(text);
    if (!m) continue;
    const span = { start: m.index, end: m.index + m[0].length };
    if (items.some((i) => i.span && overlaps(i.span, span))) continue;
    if (contactSpans.some((c) => overlaps(c, span))) continue; // ".co.uk" in an email is not a domain request
    items.push({
      id: `r-field-${field.key}`,
      category: field.category,
      label: "unclear",
      text: field.missing,
      quote: m[0],
      span,
      reason: "Mentioned, but not spelled out clearly enough to price",
      source: "rules",
      checklistField: field.key,
    });
  }
  return items;
}
