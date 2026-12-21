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
  return findField(type, item.checklistField)?.priority ?? CATEGORY_PRIORITY[item.category];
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

/** A short noun phrase naming the open item, used when several items share one question. */
function nameForItem(item: ReviewItem, type: ProjectType): string {
  const field = findField(type, item.checklistField);
  if (item.label === "unclear" && item.quote && !field) return `meaning of “${shorten(item.quote, 3)}”`;
  if (field) return field.name;
  return shorten(item.text.charAt(0).toLowerCase() + item.text.slice(1), 3);
}

function joinNames(names: string[]): string {
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function templateQuestions(open: ReviewItem[], type: ProjectType, chunk: number): Omit<ClientQuestion, "id">[] {
  const out: Omit<ClientQuestion, "id">[] = [];
  for (const cat of CATEGORY_ORDER) {
    const inCat = open.filter((i) => i.category === cat);
    // Within a category, keep priorities apart so a P3 detail never rides on a P1 question.
    for (const p of [1, 2, 3] as Priority[]) {
      const group = inCat.filter((i) => priorityOf(i, type) === p);
      for (let k = 0; k < group.length; k += chunk) {
        const part = group.slice(k, k + chunk);
        let text =
          part.length === 1
            ? questionForItem(part[0], type)
            : `Could you confirm the ${joinNames(part.map((i) => nameForItem(i, type)))}?`;
        if (wordCount(text) > MAX_WORDS) text = `Could you confirm the ${joinNames(part.map((i) => nameForItem(i, type)).map((n) => shorten(n, 2)))}?`;
        out.push({ priority: p, text, resolves: part.map((i) => i.id) });
      }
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
  const covered = new Set<string>();

  const fromModel: Omit<ClientQuestion, "id">[] = [];
  for (const q of modelQuestions) {
    const resolves = q.resolves.filter((id) => openIds.has(id));
    if (resolves.length === 0) continue; // everything it asked about is now settled or deleted
    if (wordCount(q.text) > MAX_WORDS) continue; // too long to send as-is; a template takes over
    const priority = Math.min(...resolves.map((id) => priorityOf(openIds.get(id)!, type))) as Priority;
    fromModel.push({ priority, text: q.text.trim(), resolves });
  }

  let best: Omit<ClientQuestion, "id">[] = [];
  for (const chunk of [3, 4, 5, 6]) {
    covered.clear();
    const modelPart: Omit<ClientQuestion, "id">[] = [];
    const seenText = new Set<string>();
    for (const q of fromModel) {
      if (seenText.has(normQ(q.text))) continue;
      seenText.add(normQ(q.text));
      modelPart.push(q);
      q.resolves.forEach((id) => covered.add(id));
    }
    const uncovered = open.filter((i) => !covered.has(i.id));
    const all = [...modelPart, ...templateQuestions(uncovered, type, chunk)].filter((q) => {
      const k = normQ(q.text);
      if (seenText.has(k) && !modelPart.includes(q)) return false;
      seenText.add(k);
      return true;
    });
    best = all;
    const blocking = all.filter((q) => q.priority <= 2).length;
    if (blocking <= MAX_QUESTIONS) break;
    // Too many P1/P2 questions to fit: fold model questions into templates and group harder.
    fromModel.length = 0;
  }

  const catIndex = (q: Omit<ClientQuestion, "id">) =>
    Math.min(...q.resolves.map((id) => CATEGORY_ORDER.indexOf(openIds.get(id)!.category)));
  return best
    .sort((a, b) => a.priority - b.priority || catIndex(a) - catIndex(b))
    .slice(0, MAX_QUESTIONS)
    .map((q, i) => ({ ...q, id: `q${i + 1}` }));
}
