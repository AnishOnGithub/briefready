import { z } from "zod";
import { PROJECT_TYPE_NAMES } from "./categories";
import { localStore } from "./local-store";
import { redact } from "./redact";
import { SessionStateSchema } from "./schemas";
import type { ReviewItem, ProjectType, SessionState } from "./types";

/**
 * Recent reviews, kept in this browser only and only when the user switches it on. A short list
 * (title, date, readiness) stands under one key and each review under its own, so opening the list
 * reads no client text.
 */
export const MAX_SAVED = 20;
export const MAX_TITLE = 80;
const PREFIX = "briefready:review:";

const EntrySchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().max(MAX_TITLE),
  /** The user named it: the title no longer follows the review. */
  named: z.boolean().optional(),
  /** When it last changed. */
  at: z.number(),
  percent: z.number().min(0).max(100),
  alerts: z.number().min(0),
});
export type SavedReview = z.infer<typeof EntrySchema>;
const ShelfSchema = z.object({ keep: z.boolean(), list: z.array(EntrySchema).max(100) });
export type Shelf = z.infer<typeof ShelfSchema>;

export const shelf = localStore<Shelf>("briefready:reviews", ShelfSchema, { keep: false, list: [] });

export const newReviewId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** "Website: Landing page for a bakery", "Website for a pottery studio", or the type alone while no deliverable is confirmed. */
export function reviewTitle(type: ProjectType, items: ReviewItem[]): string {
  const name = PROJECT_TYPE_NAMES[type];
  const first = items.find((i) => i.category === "deliverables" && i.label === "confirmed" && i.text.toLowerCase() !== name.toLowerCase());
  const title = !first ? name : first.text.toLowerCase().startsWith(name.toLowerCase()) ? first.text : `${name}: ${first.text}`;
  return title.slice(0, MAX_TITLE);
}

/** What was masked for the review is masked in storage too, also in the text as it was typed. */
export function maskedState(s: SessionState): SessionState {
  if (s.redact === false) return s;
  const mask = (t: string) => redact(t).text;
  return {
    ...s,
    text: mask(s.text),
    reply: s.reply && mask(s.reply),
    threadRaw: s.threadRaw && mask(s.threadRaw),
    messages: s.messages?.map((m) => ({ ...m, text: mask(m.text), ...(m.name ? { name: mask(m.name) } : {}) })),
  };
}

const remove = (id: string) => {
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    /* blocked: nothing is stored either */
  }
};

/** Save one review. False when the browser would not take it. */
export function saveReview(id: string, state: SessionState, about: { title: string; percent: number; alerts: number }): boolean {
  const masked = { ...maskedState(state), reviewId: id };
  // Through the schema, so that the same review always reads the same, whatever order it was built in.
  const raw = JSON.stringify(SessionStateSchema.safeParse(masked).data ?? masked);
  const { keep, list } = shelf.read();
  const known = list.find((r) => r.id === id);
  try {
    // Opening a review is not a change to it.
    if (known && localStorage.getItem(PREFIX + id) === raw) return true;
    localStorage.setItem(PREFIX + id, raw);
  } catch {
    return false;
  }
  const entry: SavedReview = { id, at: Date.now(), percent: about.percent, alerts: about.alerts, ...(known?.named ? { title: known.title, named: true } : { title: about.title }) };
  const next = [entry, ...list.filter((r) => r.id !== id)].sort((a, b) => b.at - a.at);
  next.slice(MAX_SAVED).forEach((r) => remove(r.id));
  if (shelf.write({ keep, list: next.slice(0, MAX_SAVED) })) return true;
  if (!known) remove(id);
  return false;
}

/** The whole review, checked like any other input. Null when it is gone or damaged. */
export function openReview(id: string): SessionState | null {
  try {
    const parsed = SessionStateSchema.safeParse(JSON.parse(localStorage.getItem(PREFIX + id) ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function renameReview(id: string, title: string): void {
  const { keep, list } = shelf.read();
  const t = title.trim().slice(0, MAX_TITLE);
  if (t) shelf.write({ keep, list: list.map((r) => (r.id === id ? { ...r, title: t, named: true } : r)) });
}

export function deleteReview(id: string): void {
  remove(id);
  const { keep, list } = shelf.read();
  shelf.write({ keep, list: list.filter((r) => r.id !== id) });
}

export function deleteAllReviews(): void {
  const { keep, list } = shelf.read();
  list.forEach((r) => remove(r.id));
  shelf.write({ keep, list: [] });
}

/** False when the browser blocks storage: the switch then stays off. */
export function setKeep(keep: boolean): boolean {
  const { list } = shelf.read();
  if (shelf.write({ keep, list }) || !keep) return true;
  shelf.write({ keep: false, list });
  return false;
}
