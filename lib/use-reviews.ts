"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { deleteAllReviews, deleteReview, newReviewId, openReview, reviewTitle, saveReview, setKeep, shelf } from "./saved-reviews";
import type { BriefReadyState } from "./use-briefready";

/** Ties the review on screen to the ones kept on this device. `active`: a finished review is on screen. */
export function useReviews(s: BriefReadyState, active: boolean, onToast: (m: string, undo?: () => void) => void) {
  const state = useSyncExternalStore(shelf.subscribe, shelf.read, shelf.empty);
  const [blocked, setBlocked] = useState(false);
  const [asking, setAsking] = useState(false);
  /** Said once, then the app carries on without saving. */
  const told = useRef(false);
  const { saved, reviewId, setReviewId } = s;
  const percent = s.readiness.percent;
  const openAlerts = s.alerts.filter((a) => a.status === "open").length;

  const refuse = useCallback(() => {
    setBlocked(true);
    if (!told.current) onToast("Not saved: this browser’s storage is full or blocked");
    told.current = true;
  }, [onToast]);

  useEffect(() => {
    if (!state.keep || !active || !reviewId || told.current) return;
    // The browser answers whether it stored the review only once it is tried.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!saveReview(reviewId, saved, { title: reviewTitle(s.projectType, s.items), percent, alerts: openAlerts })) refuse();
  }, [state.keep, active, reviewId, saved, s.projectType, s.items, percent, openAlerts, refuse]);

  const keep = useCallback(
    (on: boolean) => {
      told.current = false;
      setBlocked(false);
      if (!setKeep(on)) return refuse();
      setAsking(!on);
      // A review that was deleted while it stayed on screen is kept again.
      if (on && reviewId === "") setReviewId(newReviewId());
    },
    [refuse, reviewId, setReviewId],
  );
  const open = useCallback(
    (id: string): boolean => {
      const found = openReview(id);
      if (!found) {
        onToast("This review can’t be opened: its saved copy is damaged");
        return false;
      }
      const before = s.saved;
      const work = before.text.trim() || before.threadRaw?.trim() || before.result;
      s.open(found);
      onToast("Review opened", work ? () => s.open(before) : undefined);
      return true;
    },
    [s, onToast],
  );
  const remove = useCallback(
    (id: string) => {
      deleteReview(id);
      if (id === reviewId) setReviewId("");
    },
    [reviewId, setReviewId],
  );
  const removeAll = useCallback(() => {
    deleteAllReviews();
    setAsking(false);
    if (reviewId) setReviewId("");
  }, [reviewId, setReviewId]);

  return { shelf: state, blocked, asking, answered: useCallback(() => setAsking(false), []), keep, open, remove, removeAll };
}
