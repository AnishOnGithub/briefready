"use client";

import { Info, RotateCcw, TriangleAlert, WifiOff, X, Zap } from "lucide-react";
import { useEffect, useRef } from "react";
import type { UiError } from "@/lib/api-client";
import type { AnalysisResult } from "@/lib/types";
import { Button, IconButton } from "./ui/button";

export function ErrorPanel({ error, onRetry, onQuick, onDismiss }: { error: UiError; onRetry: () => void; onQuick: () => void; onDismiss: () => void }) {
  const Icon = error.kind === "offline" ? WifiOff : TriangleAlert;
  return (
    <div role="alert" className="rise flex items-start gap-3 rounded-card bg-missing-tint px-4 py-3">
      <Icon size={16} className="mt-[3px] shrink-0 text-missing" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{error.title}</p>
        <p className="text-13">{error.message}</p>
        {error.retryable && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button size="sm" onClick={onRetry}>
              <RotateCcw size={14} aria-hidden /> Retry
            </Button>
            <Button size="sm" onClick={onQuick}>
              <Zap size={14} aria-hidden /> Use the quick check
            </Button>
          </div>
        )}
      </div>
      <IconButton label="Dismiss message" small onClick={onDismiss} className="-mr-1.5 -mt-0.5">
        <X size={16} aria-hidden />
      </IconButton>
    </div>
  );
}

/** Shown in place of a review, or above one in which the client said nothing that can be used. */
export function NotARequest({ onAnyway }: { onAnyway?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  // On a phone it opens below the button that was pressed.
  useEffect(() => {
    // In braces: newer browsers return a promise here, which React would take for a cleanup.
    void box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div ref={box} role="alert" className="rise flex scroll-m-4 flex-wrap items-center gap-x-3 gap-y-2 rounded-card bg-unclear-tint px-4 py-3 text-14">
      <span className="flex min-w-0 flex-1 basis-60 items-start gap-2.5">
        <Info size={16} className="mt-[3px] shrink-0 text-unclear" aria-hidden />
        <span>This doesn’t look like a project request. Paste the client’s message about the work they want.</span>
      </span>
      {onAnyway && (
        <Button size="sm" onClick={onAnyway}>
          Analyse anyway
        </Button>
      )}
    </div>
  );
}

/** Calm banner above a review made without AI. Retry is offered only when trying again can help. */
export function ModeBanner({ meta, aiReady, onRetry }: { meta: AnalysisResult["meta"]; aiReady: boolean; onRetry: () => void }) {
  if (meta.mode === "full") return null;
  if (!meta.fallback && !meta.notice)
    return (
      <p className="no-print flex items-start gap-2.5 rounded-card border border-line bg-surface px-4 py-2 text-13 text-muted">
        <Zap size={14} className="mt-[3px] shrink-0" aria-hidden />
        <span>
          Quick check: made by rules in your browser. Nothing was sent.
          {aiReady ? " For wording the rules can’t read, choose “Full AI review” under Edit request." : ""}
        </span>
      </p>
    );
  const canRetry = meta.fallback === "busy" || meta.fallback === "unavailable";
  return (
    <div role="status" className="no-print flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card bg-unclear-tint px-4 py-2 text-13">
      <span className="flex min-w-0 flex-1 basis-60 items-start gap-2.5">
        <Info size={16} className="mt-0.5 shrink-0 text-unclear" aria-hidden />
        <span>{meta.notice ?? "This is the rule-based review."}</span>
      </span>
      {canRetry && (
        <Button size="sm" onClick={onRetry}>
          <RotateCcw size={14} aria-hidden /> Retry
        </Button>
      )}
    </div>
  );
}
