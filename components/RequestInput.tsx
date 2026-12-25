"use client";

import { ArrowRight } from "lucide-react";
import { PLACEHOLDER } from "@/lib/samples";
import type { HealthState } from "@/lib/use-health";
import type { VagueTerm } from "@/lib/types";
import { PrivacyNote } from "./PrivacyNote";
import { Kbd } from "./ui/bits";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/field";

export const MAX_CHARS = 8000;

interface Props {
  value: string;
  onChange: (v: string) => void;
  onAnalyse: () => void;
  redact: boolean;
  onRedactChange: (v: boolean) => void;
  health: HealthState;
  vague: VagueTerm[];
}

/** One box: the text on top, everything you can do with it along the bottom edge. */
export function RequestInput({ value, onChange, onAnalyse, redact, onRedactChange, health, vague }: Props) {
  const len = value.length;
  const over = len > MAX_CHARS;
  const words = [...new Set(vague.map((v) => `“${v.term}”`))];

  return (
    <div className="space-y-3">
      <PrivacyNote id="privacy-note" health={health} />
      <div
        className={`rounded-card border bg-surface transition-colors focus-within:outline-1 ${over ? "border-missing outline-missing" : "border-field focus-within:border-accent focus-within:outline-accent"}`}
      >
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
          className="block min-h-60 w-full resize-y rounded-t-card bg-transparent p-4 text-16 outline-none"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line p-3">
          <label className="flex cursor-pointer items-center gap-2 text-13">
            <Checkbox checked={redact} onChange={(e) => onRedactChange(e.target.checked)} />
            Mask emails &amp; phone numbers
          </label>
          <span id="char-count" className={`font-mono text-12 sm:ml-auto ${over ? "font-medium text-missing" : "text-muted"}`} aria-live={over ? "polite" : "off"}>
            {len.toLocaleString("en")} / {MAX_CHARS.toLocaleString("en")}
            {over ? " · too long" : ""}
          </span>
          <Button variant="primary" onClick={onAnalyse} disabled={value.trim() === "" || over} className="w-full sm:w-auto" aria-keyshortcuts="Control+Enter Meta+Enter">
            Analyse request <ArrowRight size={16} aria-hidden />
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-13 text-muted">
        <p className="md:min-h-5">
          {words.length > 0 && (
            <>
              Vague so far: {words.slice(0, 6).join(", ")}
              {words.length > 6 ? ` and ${words.length - 6} more` : ""}
            </>
          )}
        </p>
        <p className="hidden items-center gap-1 md:flex">
          <Kbd>Ctrl / ⌘</Kbd>
          <Kbd>Enter</Kbd>
          <span className="ml-1">to analyse</span>
        </p>
      </div>
    </div>
  );
}
