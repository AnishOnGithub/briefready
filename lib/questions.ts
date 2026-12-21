import { CATEGORY_ORDER, CATEGORY_PRIORITY } from "./categories";
import { findField } from "./checklists";
import { detectVagueTerms } from "./vague-terms";
import type { ClientQuestion, Priority, ProjectType, ReviewItem } from "./types";

/**
 * Improvement 3: prioritised, ready-to-send client questions.
 * P1 Needed to quote · P2 Needed to start · P3 Nice to know. At most 8, P1 first,
 * each at most 20 words, each linked to the item(s) it resolves.
 */
export const MAX_QUESTIONS = 8;
export const MAX_WORDS = 20;

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function priorityOf(item: ReviewItem, type: ProjectType): Priority {
  const field = findField(type, item.checklistField);
  if (field) return field.priority;
  // A vague word found by rule ("maybe", "nice to have") is worth asking about, but on its own
  // it does not block pricing: at most P2.
  if (item.source === "rules" && item.id.startsWith("r-vague-")) return Math.max(2, CATEGORY_PRIORITY[item.category]) as Priority;
  return CATEGORY_PRIORITY[item.category];
}

export const isOpen = (i: ReviewItem) => i.label === "missing" || i.label === "unclear";

const shorten = (s: string, words: number) => {
  const w = s.trim().replace(/[.?!]+$/, "").split(/\s+/);
  return w.length <= words ? w.join(" ") : `${w.slice(0, words).join(" ")}…`;
};

/** One specific question for one open item. */
export function questionForItem(item: ReviewItem, type: ProjectType): string {
  const field = findField(type, item.checklistField);
  if (item.label === "unclear" && item.quote) {
    const vague = detectVagueTerms(item.quote)[0];
    if (vague) return vague.ask;
    if (field) return field.question;
    return `Could you say more about what you mean by “${shorten(item.quote, 6)}”?`;
  }
  if (field) return field.question;
  return `Could you tell us more about the ${shorten(item.text.charAt(0).toLowerCase() + item.text.slice(1), 8)}?`;
}

/** Field name for an open item, used in combined questions ("hosting and domain"). */
function nameForItem(item: ReviewItem, type: ProjectType): string {
  const field = findField(type, item.checklistField);
  if (field) return field.name;
  return shorten(item.text.charAt(0).toLowerCase() + item.text.slice(1), 3);
}

/** Unclear items whose quote no checklist field names: asked about in the client's own words. */
const askByQuote = (i: ReviewItem, type: ProjectType) => i.label === "unclear" && Boolean(i.quote) && !findField(type, i.checklistField);

function joinNames(names: string[]): string {
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** One question for several open items: "Could you tell us what “X” means, and your A and B?" */
function groupText(part: ReviewItem[], type: ProjectType): string {
  if (part.length === 1) return questionForItem(part[0], type);
  const quoted = part.filter((i) => askByQuote(i, type));
  const named = part.filter((i) => !askByQuote(i, type));
  const build = (words: number) => {
    const qs = quoted.map((i) => `“${shorten(i.quote!, words)}”`);
    const ns = named.map((i) => shorten(nameForItem(i, type), words + 1));
    if (qs.length === 0) return `Could you tell us about your ${joinNames(ns)}?`;
    const what = `what ${joinNames(qs)} ${qs.length === 1 ? "means" : "mean"}`;
    return ns.length === 0 ? `Could you tell us ${what}?` : `Could you tell us ${what}, and your ${joinNames(ns)}?`;
  };
  const text = build(4);
  return wordCount(text) <= MAX_WORDS ? text : build(2);
}

/**
 * Template questions for open items no model question covers.
 * "category": one question per category and priority (most specific wording).
 * "priority": items of the same priority share questions across categories (fewer questions).
 */
function templateQuestions(
  open: ReviewItem[],
  type: ProjectType,
  chunk: number,
  by: "category" | "priority",
): Omit<ClientQuestion, "id">[] {
  const out: Omit<ClientQuestion, "id">[] = [];
  const ordered = [...open].sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category));
  const buckets: ReviewItem[][] = [];
  for (const p of [1, 2, 3] as Priority[]) {
    const atP = ordered.filter((i) => priorityOf(i, type) === p);
    if (by === "priority") buckets.push(atP);
    else for (const cat of CATEGORY_ORDER) buckets.push(atP.filter((i) => i.category === cat));
  }
  for (const group of buckets) {
    // Single specific questions read best: only group when a bucket has several items.
    for (let k = 0; k < group.length; k += chunk) {
      const part = group.slice(k, k + chunk);
      out.push({ priority: priorityOf(part[0], type), text: groupText(part, type), resolves: part.map((i) => i.id) });
    }
  }
  return out;
}

const normQ = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Build the final question list from the (possibly edited) items.
 * Model-written questions are kept when they are short enough and still point at open items;
 * every open item not covered gets a template question. Re-run on every edit.
 */
export function buildQuestions(
  items: ReviewItem[],
  type: ProjectType,
  modelQuestions: ClientQuestion[] = [],
): ClientQuestion[] {
  const open = items.filter(isOpen);
  const openIds = new Map(open.map((i) => [i.id, i]));
  const fromModel: Omit<ClientQuestion, "id">[] = [];
  for (const q of modelQuestions) {
    const resolves = q.resolves.filter((id) => openIds.has(id));
    if (resolves.length === 0) continue; // everything it asked about is now settled or deleted
    if (wordCount(q.text) > MAX_WORDS) continue; // too long to send as-is; a template takes over
    const priority = Math.min(...resolves.map((id) => priorityOf(openIds.get(id)!, type))) as Priority;
    fromModel.push({ priority, text: q.text.trim(), resolves });
  }

  // Try strategies from "most specific" to "most compact" until every P1/P2 item fits in 8 questions.
  const strategies: Array<{ useModel: boolean; by: "category" | "priority"; chunk: number }> = [
    { useModel: true, by: "category", chunk: 3 },
    { useModel: true, by: "priority", chunk: 3 },
    { useModel: true, by: "priority", chunk: 4 },
    { useModel: false, by: "category", chunk: 3 },
    { useModel: false, by: "priority", chunk: 3 },
    { useModel: false, by: "priority", chunk: 4 },
    { useModel: false, by: "priority", chunk: 6 },
  ];
  let best: Omit<ClientQuestion, "id">[] = [];
  for (const st of strategies) {
    const covered = new Set<string>();
    const modelPart: Omit<ClientQuestion, "id">[] = [];
    const seenText = new Set<string>();
    if (st.useModel) {
      for (const q of fromModel) {
        if (seenText.has(normQ(q.text))) continue;
        seenText.add(normQ(q.text));
        modelPart.push(q);
        q.resolves.forEach((id) => covered.add(id));
      }
    }
    const uncovered = open.filter((i) => !covered.has(i.id));
    const templates = templateQuestions(uncovered, type, st.chunk, st.by).filter((q) => {
      const k = normQ(q.text);
      if (seenText.has(k)) return false;
      seenText.add(k);
      return true;
    });
    best = [...modelPart, ...templates];
    if (best.filter((q) => q.priority <= 2).length <= MAX_QUESTIONS) break;
  }

  const catIndex = (q: Omit<ClientQuestion, "id">) =>
    Math.min(...q.resolves.map((id) => CATEGORY_ORDER.indexOf(openIds.get(id)!.category)));
  return best
    .sort((a, b) => a.priority - b.priority || catIndex(a) - catIndex(b))
    .slice(0, MAX_QUESTIONS)
    .map((q, i) => ({ ...q, id: `q${i + 1}` }));
}
