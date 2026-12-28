"use client";

import { useCallback, useSyncExternalStore } from "react";
import { FREE_AI_REVIEWS_PER_DAY, type ReviewPlan } from "./plans";

/**
 * Today's AI reviews, the "Preview access" switch and the chosen review, kept in this browser only. It is a demo of a
 * plan limit, not a lock: the server knows nothing about it.
 */
const KEY = "briefready:plan";
interface Stored {
  day: string;
  used: number;
  preview: boolean;
  /** Remembered, so someone who chose to send nothing to an AI does not have to choose again. */
  choice?: ReviewPlan;
  /** The day the guided demo last used an AI review: it counts once a day, however often it is opened. */
  demo?: string;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const EMPTY: Stored = { day: "", used: 0, preview: false };
let cached: { raw: string | null; value: Stored } = { raw: null, value: EMPTY };
const listeners = new Set<() => void>();

function read(): Stored {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return cached.value;
  }
  if (raw === cached.raw) return cached.value;
  let value = EMPTY;
  try {
    const p = JSON.parse(raw ?? "{}") as Partial<Stored>;
    value = { day: String(p.day ?? ""), used: Number(p.used) || 0, preview: p.preview === true, choice: p.choice === "quick" || p.choice === "full" ? p.choice : undefined, demo: typeof p.demo === "string" ? p.demo : undefined };
  } catch {
    /* tampered: start fresh */
  }
  cached = { raw, value };
  return value;
}
function write(value: Stored) {
  const raw = JSON.stringify(value);
  cached = { raw, value };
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
  const s = useSyncExternalStore(subscribe, read, () => EMPTY);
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
  const setPreview = useCallback((preview: boolean) => write({ ...read(), preview }), []);
  const choose = useCallback((choice: ReviewPlan) => write({ ...read(), choice }), []);
  return { choice: s.choice, choose, used, limit: FREE_AI_REVIEWS_PER_DAY, preview: s.preview, reached: !s.preview && used >= FREE_AI_REVIEWS_PER_DAY, countReview, countDemo, setPreview };
}
export type PlanState = ReturnType<typeof usePlan>;
