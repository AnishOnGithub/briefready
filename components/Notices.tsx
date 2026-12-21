"use client";

import { Info, RotateCcw, TriangleAlert, WifiOff, X } from "lucide-react";
import type { UiError } from "@/lib/api-client";
import type { AnalysisResult } from "@/lib/types";

export function ErrorPanel({ error, onRetry, onDismiss }: { error: UiError; onRetry: () => void; onDismiss: () => void }) {
  const Icon = error.kind === "offline" ? WifiOff : TriangleAlert;
  return (
    <div role="alert" className="rise flex items-start gap-3 border-l-2 border-missing bg-paper-2 px-4 py-3">
      <Icon size={18} className="mt-0.5 shrink-0 text-missing" aria-hidden />
      <div className="flex-1">
        <p className="font-medium">{error.title}</p>
        <p className="text-sm text-ink-2">{error.message}</p>
      </div>
      {error.retryable && (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-sm border border-ink px-3 py-1.5 text-sm font-medium hover:bg-ink hover:text-paper">
          <RotateCcw size={14} aria-hidden /> Retry
        </button>
      )}
      <button type="button" onClick={onDismiss} aria-label="Dismiss message" className="rounded p-1 text-ink-3 hover:text-ink">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

/** Calm banner for rules-only and demo modes. */
export function ModeBanner({ meta, onRetry }: { meta: AnalysisResult["meta"]; onRetry: () => void }) {
  if (meta.mode === "full") return null;
  const isDemo = meta.mode === "demo";
  return (
    <div role="status" className="no-print flex flex-wrap items-center gap-x-3 gap-y-1 border-l-2 border-unclear-mark bg-paper-2 px-4 py-2.5 text-sm">
      <Info size={16} className="shrink-0 text-unclear" aria-hidden />
      <span className="font-mono text-xs font-medium uppercase tracking-wider text-unclear">{isDemo ? "Demo" : "Rule-based"}</span>
      <span className="flex-1 text-ink-2">{meta.notice ?? (isDemo ? "Demo mode." : "AI analysis unavailable, showing rule-based review.")}</span>
      {!isDemo && (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 font-medium underline underline-offset-4">
          <RotateCcw size={14} aria-hidden /> Retry
        </button>
      )}
    </div>
  );
}
