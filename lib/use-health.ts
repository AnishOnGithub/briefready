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

export interface AiStatus {
  tone: "ready" | "limited" | "down" | "loading";
  /** For the header. */
  short: string;
  /** For the footer. */
  text: string;
}

export function aiStatus(h: HealthState): AiStatus {
  if (h === undefined) return { tone: "loading", short: "Checking…", text: "Checking service…" };
  if (h === null) return { tone: "down", short: "Offline", text: "Server unreachable" };
  if (aiReady(h) && h.provider) return { tone: "ready", short: "AI ready", text: `AI ready (${PROVIDER_LABEL[h.provider]})` };
  return { tone: "limited", short: "Rules only", text: h.unavailable === "region" ? "Rule-based only (AI not offered in your country yet)" : "Rule-based only" };
}
