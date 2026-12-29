import { isSingleAnswer } from "./carry-over";
import { takenBack } from "./scope";
import type { MessageRange, ReviewItem } from "./types";

/**
 * In a conversation the client's later words win. For topics with one answer (deadline, budget,
 * pages, platforms) the latest message that gives one replaces the earlier ones, which stay on the
 * point as its history. A later vague remark never replaces a clear answer: both are shown.
 */
export function applyTimeline(items: ReviewItem[], ranges: MessageRange[], text: string): ReviewItem[] {
  const order = new Map(ranges.map((r, n) => [r.id, n]));
  const at = (i: ReviewItem) => order.get(i.messageId ?? "") ?? -1;
  const drop = new Set<string>();
  const history = new Map<string, NonNullable<ReviewItem["history"]>>();

  for (const field of new Set(items.map((i) => i.checklistField).filter(isSingleAnswer))) {
    const said = items.filter((i) => i.checklistField === field && i.label !== "missing" && i.messageId).sort((a, b) => at(a) - at(b));
    const confirmed = said.filter((i) => i.label === "confirmed");
    const winner = confirmed.at(-1) ?? said.at(-1);
    if (!winner) continue;
    const earlier = said.filter((i) => at(i) < at(winner));
    if (earlier.length === 0) continue;
    earlier.forEach((i) => drop.add(i.id));
    history.set(winner.id, earlier.slice(-20).map((i) => ({ quote: i.quote ?? i.text, messageId: i.messageId })));
  }

  // "We don't need the blog any more", said in a later message.
  const back = new Map<string, string>();
  for (const r of ranges)
    for (const t of takenBack(items.filter((i) => at(i) < order.get(r.id)!), text.slice(r.start, r.end))) back.set(t.id, `Message ${r.id.replace(/\D/g, "")} takes this back: “${t.quote}”`);

  return items
    .filter((i) => !drop.has(i.id))
    .map((i) => {
      const h = history.get(i.id);
      const reason = back.get(i.id);
      return { ...i, ...(h ? { history: h } : {}), ...(reason && i.label === "confirmed" ? { label: "unclear" as const, reason } : {}) };
    });
}

/** Between a reply and the next one. The box holds one reply at a time; the review reads them all. */
export const NEXT_REPLY = "\n\n———\n\n";

/**
 * The same rule for replies to a single message: the latest clear answer replaces the request's
 * and that of an earlier reply. Two answers inside one reply are both kept, for the user to settle.
 */
export function applyReplies(items: ReviewItem[], reply: string): ReviewItem[] {
  // Which text said it: 0 is the request, 1 the first reply.
  const at = (i: ReviewItem) => (i.origin === "reply" ? 1 + reply.slice(0, i.span?.start ?? 0).split(NEXT_REPLY).length - 1 : 0);
  const drop = new Set<string>();
  const history = new Map<string, NonNullable<ReviewItem["history"]>>();
  for (const field of new Set(items.map((i) => i.checklistField).filter(isSingleAnswer))) {
    const said = items.filter((i) => i.checklistField === field && i.label !== "missing" && i.origin !== "later").sort((a, b) => at(a) - at(b));
    const winner = said.filter((i) => i.label === "confirmed").at(-1);
    if (!winner || winner.origin !== "reply") continue;
    const earlier = said.filter((i) => at(i) < at(winner));
    earlier.forEach((i) => drop.add(i.id));
    const other = earlier.filter((i) => (i.quote ?? i.text).toLowerCase() !== (winner.quote ?? winner.text).toLowerCase());
    if (other.length > 0) history.set(winner.id, other.slice(-20).map((i) => ({ quote: i.quote ?? i.text })));
  }

  // "We don't need the blog any more", said in a reply to the request that asked for it.
  const back = new Map<string, string>();
  reply.split(NEXT_REPLY).forEach((part, n) => {
    for (const t of takenBack(items.filter((i) => at(i) <= n), part)) back.set(t.id, `The reply takes this back: “${t.quote}”`);
  });
  return items
    .filter((i) => !drop.has(i.id))
    .map((i) => {
      const reason = i.label === "confirmed" ? back.get(i.id) : undefined;
      return { ...i, ...(history.has(i.id) ? { history: history.get(i.id) } : {}), ...(reason ? { label: "unclear" as const, reason } : {}) };
    });
}

/** What the review reads after a new reply: every reply so far, or the corrected one in place of the old. */
export function joinReplies(before: string | undefined, next: string): string {
  if (!before?.trim()) return next;
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const now = new Set(words(next));
  const parts = before.split(NEXT_REPLY);
  const last = words(parts.at(-1)!);
  // The last reply once more, corrected or longer.
  if (last.length > 0 && last.filter((w) => now.has(w)).length >= last.length * 0.8) return [...parts.slice(0, -1), next].join(NEXT_REPLY);
  return `${before}${NEXT_REPLY}${next}`;
}
