"use client";

import { SAMPLES, type SampleRequest } from "@/lib/samples";

export function SampleChips({ onPick, disabled }: { onPick: (s: SampleRequest) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sample requests">
      <span className="mr-1 font-mono text-xs uppercase tracking-[0.12em] text-ink-3">Try a sample</span>
      {SAMPLES.map((s) => (
        <button
          key={s.id}
          type="button"
          disabled={disabled}
          onClick={() => onPick(s)}
          className="rounded-full border border-rule-strong px-3 py-1 text-sm text-ink-2 transition-colors hover:border-ink hover:text-ink disabled:opacity-50"
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
