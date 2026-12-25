import { mergeChecklist } from "./merge";
import { normalise } from "./quote-check";
import type { DeletedPoint, ProjectType, ReviewItem } from "./types";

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

  const mine = previous.filter((p) => p.source === "user");
  return mergeChecklist([...current, ...later, ...mine], type, dismissedFields(deleted));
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
