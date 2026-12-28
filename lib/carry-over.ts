import { findField } from "./checklists";
import { mergeChecklist } from "./merge";
import { normalise } from "./quote-check";
import type { Category, DeletedPoint, ProjectType, ReviewItem } from "./types";

/**
 * Carry the user's work (edits, relabels, deletions, added points) from one analysis to the next.
 * The user's changes always win over a new analysis; only the client's own later words can
 * replace them, and then only for the same single-answer topic.
 */

/** Topics with one answer. A new confirmed answer replaces the old one; features and tools add up instead. */
const SINGLE_ANSWER = new Set(["deadline", "budget", "pages", "platforms"]);
export const isSingleAnswer = (field: string | undefined) => field !== undefined && SINGLE_ANSWER.has(field);

const norm = (s: string) => normalise(s).text;

/** The same point in two analyses: same id, or the same topic quoting (nearly) the same words. */
export function samePoint(a: DeletedPoint, b: DeletedPoint): boolean {
  if (a.id === b.id) return true;
  if ((a.origin ?? "request") !== (b.origin ?? "request") || !a.quote || !b.quote) return false;
  const sameTopic = a.checklistField && b.checklistField ? a.checklistField === b.checklistField : a.category === b.category;
  if (!sameTopic) return false;
  const [short, long] = [norm(a.quote), norm(b.quote)].sort((x, y) => x.length - y.length);
  return long.includes(short) && short.length >= long.length * 0.5;
}

export const toDeleted = (i: ReviewItem): DeletedPoint => ({ id: i.id, category: i.category, checklistField: i.checklistField, quote: i.quote, origin: i.origin });

/** Checklist topics that must not come back as Missing, because the user deleted the point about them. */
export const dismissedFields = (deleted: DeletedPoint[]) => new Set(deleted.map((d) => d.checklistField).filter((f): f is string => Boolean(f)));

const FEATURE_LIST = new Set(["features", "core_features"]);

/**
 * The user's own answer to a topic settles it: nothing about it is Missing or Unclear any more.
 * Hedged features are the exception, because each is a decision of its own.
 */
function settledByUser(items: ReviewItem[]): ReviewItem[] {
  const mine = new Set(items.filter((i) => i.source === "user" && i.label === "confirmed" && i.checklistField).map((i) => i.checklistField));
  return items.filter((i) => {
    if (i.source === "user" || !i.checklistField || !mine.has(i.checklistField)) return true;
    return i.label === "confirmed" || (i.label === "unclear" && FEATURE_LIST.has(i.checklistField));
  });
}

/** The name of a topic as the brief shows it: "Budget range". */
export const fieldLabel = (type: ProjectType, key: string | undefined) => {
  const name = findField(type, key)?.name;
  return name && name.charAt(0).toUpperCase() + name.slice(1);
};

/** Fill in a "To be confirmed" field of the brief: a Confirmed point that the user added. */
export function fillField(items: ReviewItem[], answer: { id: string; category: Category; field?: string; text: string }, type: ProjectType): ReviewItem[] {
  const value = answer.text.trim();
  if (!value) return items;
  // Outside its row "me" or "10 June" says little, so the point carries the name of the topic.
  const own = items.find((i) => i.own && i.checklistField === answer.field)?.own;
  const label = own?.name ?? fieldLabel(type, answer.field);
  const point: ReviewItem = { id: answer.id, category: answer.category, label: "confirmed", text: (label ? `${label}: ${value}` : value).slice(0, 400), source: "user", checklistField: label ? answer.field : undefined, ...(own ? { own } : {}) };
  return settledByUser([...items, point]);
}

/** Delete a point. One that the user had filled in gives way to what the analysis said about the topic. */
export function removePoint(items: ReviewItem[], id: string, { original, deleted, type }: { original: ReviewItem[]; deleted: DeletedPoint[]; type: ProjectType }): ReviewItem[] {
  const gone = items.find((i) => i.id === id);
  const rest = items.filter((i) => i.id !== id);
  const field = gone?.source === "user" ? gone.checklistField : undefined;
  if (!field || rest.some((i) => i.source === "user" && i.checklistField === field)) return rest;
  const back = original.filter((o) => o.checklistField === field && !rest.some((i) => i.id === o.id) && !deleted.some((d) => samePoint(d, o)));
  return mergeChecklist([...rest, ...back], type, dismissedFields(deleted));
}

const withoutMissing = (items: ReviewItem[], answered: ReviewItem[]) => items.filter((i) => i.label !== "missing" || !answered.some((a) => a.checklistField === i.checklistField));

/** Points made from a short answer under one of our questions (lib/answers.ts). */
export const ANSWER_ID = "answer-";
export const isAnswer = (i: Pick<ReviewItem, "id">) => i.id.startsWith(ANSWER_ID);

export interface CarryInput {
  /** The points on screen, with the user's changes. */
  previous: ReviewItem[];
  /** The points of the new analysis. */
  next: ReviewItem[];
  deleted: DeletedPoint[];
  type: ProjectType;
  /** The texts the new analysis read: an edited point stays only while its quote still exists. */
  request: string;
  reply?: string;
}

export function carryOver({ previous, next, deleted, type, request, reply }: CarryInput): ReviewItem[] {
  const edited = previous.filter((p) => p.source !== "user" && p.changedFrom);
  // "Looks right" holds for as long as the reason for the flag is the same.
  const settledChecks = new Set(previous.filter((p) => p.checkDone).map((p) => `${p.id}|${p.check?.why}`));
  const claimed = new Set<string>();

  const items = next
    .filter((n) => !deleted.some((d) => samePoint(d, n)))
    .map((n) => (n.check && settledChecks.has(`${n.id}|${n.check.why}`) ? { ...n, checkDone: true } : n))
    .map((n) => {
      const e = edited.find((p) => !claimed.has(p.id) && samePoint(p, n));
      if (!e) return n;
      claimed.add(e.id);
      if (e.text === n.text && e.label === n.label) return n; // the analysis now agrees with the user
      return { ...n, text: e.text, label: e.label, changedFrom: { label: n.label, text: n.text } };
    });

  // An edited point the new analysis no longer lists is kept while its words are still in the text,
  // unless the client's reply now answers the same single-answer topic.
  const answeredByReply = new Set(items.filter((i) => i.origin === "reply" && i.label !== "missing" && isSingleAnswer(i.checklistField)).map((i) => i.checklistField));
  const stillThere = (p: ReviewItem) => !p.quote || norm(p.origin === "reply" ? (reply ?? "") : request).includes(norm(p.quote));
  const orphans = edited.filter((p) => !claimed.has(p.id) && stillThere(p) && !answeredByReply.has(p.checklistField));
  // The user's version of a topic replaces the Missing entry for it.
  const settled = new Set(orphans.filter((o) => o.label !== "missing").map((o) => o.checklistField));
  const kept = items.filter((i) => !(i.label === "missing" && i.checklistField && settled.has(i.checklistField)));

  // Changes accepted after an agreement came from later messages, which this analysis did not read.
  const later = previous.filter((p) => p.origin === "later");
  const replaced = new Set(later.map((p) => p.checklistField).filter(isSingleAnswer));
  const current = [...kept, ...orphans.filter((o) => o.origin !== "later")].filter((i) => !replaced.has(i.checklistField));

  // A short answer under one of our questions: the texts alone don't show what it was about.
  const answers = previous.filter((p) => isAnswer(p) && !p.changedFrom && stillThere(p) && (p.own || findField(type, p.checklistField)) && !items.some((i) => i.label !== "missing" && i.checklistField === p.checklistField) && !deleted.some((d) => samePoint(d, p)));

  // The user's own answer stays until the client gives a clear one.
  const clearReply = new Set(items.filter((i) => i.origin === "reply" && i.label === "confirmed" && isSingleAnswer(i.checklistField)).map((i) => i.checklistField));
  const mine = previous.filter((p) => p.source === "user" && !(p.checklistField && clearReply.has(p.checklistField)));
  return mergeChecklist(settledByUser([...withoutMissing(current, answers), ...answers, ...later, ...mine]), type, dismissedFields(deleted));
}

const shingles = (s: string) => {
  const w = norm(s).split(" ").filter(Boolean);
  return new Set(w.length < 3 ? [w.join(" ")] : w.slice(0, -2).map((_, i) => w.slice(i, i + 3).join(" ")));
};

/**
 * Is this the same request, edited, or a different client's message? The user's changes only make
 * sense for the same request. "Same" means at least half of the shorter text is in the other one.
 */
export function isSameRequest(a: string, b: string): boolean {
  if (!a.trim() || !b.trim()) return false;
  const [x, y] = [shingles(a), shingles(b)];
  const [small, big] = x.size <= y.size ? [x, y] : [y, x];
  return [...small].filter((t) => big.has(t)).length >= small.size * 0.5;
}
