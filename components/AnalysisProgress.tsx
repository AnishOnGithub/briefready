"use client";

import { Check, LoaderCircle } from "lucide-react";
import { STEPS } from "@/lib/use-briefready";

export function AnalysisProgress({ step, onCancel, purpose }: { step: number; onCancel: () => void; purpose: "analyse" | "merge" }) {
  return (
    <section aria-label="Analysis progress" className="rise mx-auto max-w-xl py-10">
      <p className="mb-5 font-serif text-2xl">{purpose === "merge" ? "Merging the client’s reply…" : "Marking up the request…"}</p>
      <ol className="space-y-3" aria-live="polite">
        {STEPS.map((label, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <li key={label} className={`flex items-center gap-3 text-sm ${done ? "text-ink-2" : current ? "font-medium text-ink" : "text-ink-3"}`} aria-current={current ? "step" : undefined}>
              <span className="flex h-5 w-5 items-center justify-center" aria-hidden>
                {done ? <Check size={16} className="text-confirmed" /> : current ? <LoaderCircle size={16} className="animate-spin" /> : <span className="h-1.5 w-1.5 rounded-full bg-rule-strong" />}
              </span>
              {label}
              <span className="sr-only">{done ? "(done)" : current ? "(in progress)" : "(waiting)"}</span>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={onCancel} className="mt-6 text-sm text-ink-2 underline decoration-rule-strong underline-offset-4 hover:text-ink">
        Cancel
      </button>
    </section>
  );
}
