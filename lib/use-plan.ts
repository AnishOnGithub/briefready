"use client";

import { useCallback, useSyncExternalStore } from "react";
import { FREE_AI_REVIEWS_PER_DAY, PREVIEW_UNTIL, type ReviewPlan } from "./plans";

/**
 * Today's AI reviews, the "Preview access" switch and the chosen review, kept in this browser only. It is a demo of a
 * plan limit, not a lock: the server knows nothing about it.
 */
const KEY = "briefready:plan";
interface Stored {
  day: string;
  used: number;
  /** The switch, once someone has used it. (An older field, "preview", also held a "false" nobody had chosen.) */
  access?: boolean;
  /** Remembered, so someone who chose to send nothing to an AI does not have to choose again. */
  choice?: ReviewPlan;
  /** The day the guided demo last used an AI review: it counts once a day, however often it is opened. */
  demo?: string;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const EMPTY: Stored = { day: "", used: 0 };
/** What is stored, with "is it open to everyone today" next to it: only the browser reads the date, never the prerender. */
type Snapshot = Stored & { open: boolean };
const PRERENDERED: Snapshot = { ...EMPTY, open: false };
let cached: { raw?: string | null; value: Snapshot } = { value: PRERENDERED };
const isOpen = () => Date.now() <= PREVIEW_UNTIL;
const listeners = new Set<() => void>();

function read(): Snapshot {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    if (cached.raw === undefined) cached = { raw: null, value: { ...EMPTY, open: isOpen() } };
    return cached.value;
  }
  if (raw === cached.raw) return cached.value;
  let value = EMPTY;
  try {
    const p = JSON.parse(raw ?? "{}") as Partial<Stored> & { preview?: boolean };
    value = { day: String(p.day ?? ""), used: Number(p.used) || 0, access: typeof p.access === "boolean" ? p.access : p.preview === true || undefined, choice: p.choice === "quick" || p.choice === "full" ? p.choice : undefined, demo: typeof p.demo === "string" ? p.demo : undefined };
  } catch {
    /* tampered: start fresh */
  }
  cached = { raw, value: { ...value, open: isOpen() } };
  return cached.value;
}
function write({ day, used, access, choice, demo }: Stored) {
  const value: Stored = { day, used, access, choice, demo };
  const raw = JSON.stringify(value);
  cached = { raw, value: { ...value, open: isOpen() } };
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    /* private mode: kept for this page only */
  }
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
  };
}

export function usePlan() {
  const s = useSyncExternalStore(subscribe, read, () => PRERENDERED);
  // No date is read while the page is prerendered: nothing is stored there.
  const used = s.day !== "" && s.day === today() ? s.used : 0;
  const countReview = useCallback(() => {
    const now = read();
    write({ ...now, day: today(), used: (now.day === today() ? now.used : 0) + 1 });
  }, []);
  const countDemo = useCallback(() => {
    if (read().demo === today()) return;
    countReview();
    write({ ...read(), demo: today() });
  }, [countReview]);
  const setPreview = useCallback((access: boolean) => write({ ...read(), access }), []);
  const choose = useCallback((choice: ReviewPlan) => write({ ...read(), choice }), []);
  const preview = s.access ?? s.open;
  return { choice: s.choice, choose, used, limit: FREE_AI_REVIEWS_PER_DAY, preview, openToAll: s.open, reached: !preview && used >= FREE_AI_REVIEWS_PER_DAY, countReview, countDemo, setPreview };
}
export type PlanState = ReturnType<typeof usePlan>;
