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
