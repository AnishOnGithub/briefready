"use client";

import { ArrowRight, ShieldCheck } from "lucide-react";
import { PLACEHOLDER } from "@/lib/samples";

export const MAX_CHARS = 8000;

interface Props {
  value: string;
  onChange: (v: string) => void;
  onAnalyse: () => void;
  busy: boolean;
  redact: boolean;
  onRedactChange: (v: boolean) => void;
  compact?: boolean;
}

export function RequestInput({ value, onChange, onAnalyse, busy, redact, onRedactChange, compact }: Props) {
  const len = value.length;
  const over = len > MAX_CHARS;
  const empty = value.trim().length === 0;

  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-3" id="privacy-note">
        <ShieldCheck size={14} className="mt-0.5 shrink-0" aria-hidden />
        <span>
          Your text is sent once to our server and to Anthropic&rsquo;s Claude API for analysis. Nothing is stored on any
          server; this tab keeps a copy only until you close it.
        </span>
      </p>
      <label htmlFor="request" className="sr-only">
        Client project request
      </label>
      <textarea
        id="request"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={PLACEHOLDER}
        aria-describedby="privacy-note char-count"
        aria-invalid={over}
        spellCheck={false}
        className={`ruled w-full resize-y rounded-sm border border-rule bg-paper-2 px-5 py-[0.875rem] font-serif text-[1.075rem] text-ink placeholder:text-ink-3 focus:border-ink focus:outline-none ${
          compact ? "min-h-[12rem]" : "min-h-[22rem]"
        }`}
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <button
          type="button"
          onClick={onAnalyse}
          disabled={busy || empty || over}
          className="group inline-flex items-center gap-2 rounded-sm bg-ink px-5 py-2.5 text-sm font-medium text-paper transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
          aria-keyshortcuts="Control+Enter Meta+Enter"
        >
          {busy ? "Analysing…" : "Analyse request"}
          <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
        </button>
        <span className="font-mono text-xs text-ink-3">Ctrl/⌘ + Enter</span>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2">
          <input
            type="checkbox"
            checked={redact}
            onChange={(e) => onRedactChange(e.target.checked)}
            className="h-4 w-4 accent-[var(--ink)]"
          />
          Mask emails &amp; phone numbers before sending
        </label>
        <span
          id="char-count"
          className={`ml-auto font-mono text-xs ${over ? "font-semibold text-missing" : "text-ink-3"}`}
          aria-live="polite"
        >
          {len.toLocaleString()} / {MAX_CHARS.toLocaleString()}
          {over ? " · too long" : ""}
        </span>
      </div>
    </div>
  );
}
