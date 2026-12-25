"use client";

import { useEffect, useState } from "react";
import type { Health } from "./ai/provider";

/** undefined while loading, null when the server cannot be reached. */
export type HealthState = Health | null | undefined;

export function useHealth(): HealthState {
  const [health, setHealth] = useState<HealthState>(undefined);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/health", { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((h: Health) => setHealth(h))
      .catch(() => {
        if (!ctrl.signal.aborted) setHealth(null);
      });
    return () => ctrl.abort();
  }, []);
  return health;
}

export const PROVIDER_LABEL = { gemini: "Gemini", anthropic: "Claude" } as const;

/** Can this visitor get an AI review? */
export const aiReady = (h: HealthState) => Boolean(h?.aiConfigured && !h.unavailable);
