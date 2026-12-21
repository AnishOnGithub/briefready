"use client";

import { ShieldCheck } from "lucide-react";
import { PROJECT_TYPE_NAMES } from "@/lib/categories";
import { PROJECT_TYPES } from "@/lib/schemas";
import type { Readiness } from "@/lib/readiness";
import type { AnalysisResult, ProjectType } from "@/lib/types";
import { LabelBadge } from "./LabelBadge";

interface Props {
  readiness: Readiness;
  meta: AnalysisResult["meta"];
  hasReply?: boolean;
  projectType: ProjectType;
  onProjectTypeChange: (t: ProjectType) => void;
}

export function ReadinessMeter({ readiness: r, meta, hasReply, projectType, onProjectTypeChange }: Props) {
  const pct = (n: number) => (r.total === 0 ? 0 : (n / r.total) * 100);
  const verdictColour = r.level === "not_ready" ? "text-missing" : r.level === "ready_to_quote" ? "text-unclear" : "text-confirmed";

  return (
    <section aria-label="Brief readiness" className="border-b border-rule pb-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <p className="font-serif text-[2.1rem] leading-none tabular-nums">
          {r.percent}
          <span className="text-lg">%</span>
          <span className="ml-2 align-middle font-sans text-xs uppercase tracking-[0.12em] text-ink-3">brief readiness</span>
        </p>
        <p className={`text-sm font-medium ${verdictColour}`}>{r.verdict}</p>
      </div>

      {/* Slim stacked bar: one colour per label, same as everywhere else */}
      <div
        className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-paper-3"
        role="img"
        aria-label={`${r.confirmed} confirmed, ${r.unclear} unclear, ${r.missing} missing`}
      >
        <div className="bg-confirmed transition-[width] duration-500" style={{ width: `${pct(r.confirmed)}%` }} />
        <div className="bg-unclear-mark transition-[width] duration-500" style={{ width: `${pct(r.unclear)}%` }} />
        <div className="bg-missing transition-[width] duration-500" style={{ width: `${pct(r.missing)}%` }} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <LabelBadge label="confirmed" count={r.confirmed} />
        <span className="text-rule-strong" aria-hidden>·</span>
        <LabelBadge label="unclear" count={r.unclear} />
        <span className="text-rule-strong" aria-hidden>·</span>
        <LabelBadge label="missing" count={r.missing} />
        <label className="ml-auto flex items-center gap-2 text-sm text-ink-2">
          Project type
          <select
            value={projectType}
            onChange={(e) => onProjectTypeChange(e.target.value as ProjectType)}
            className="rounded-sm border border-rule-strong bg-paper px-2 py-1 text-sm text-ink"
          >
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {PROJECT_TYPE_NAMES[t]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-3">
        <ShieldCheck size={13} aria-hidden className={meta.verifiedQuotes === meta.totalQuotes ? "text-confirmed" : "text-unclear"} />
        <span>
          {meta.verifiedQuotes} of {meta.totalQuotes} quotes verified in {hasReply ? "the request and reply" : "your request"}
          {meta.mode === "full" && meta.model ? ` · analysed by ${meta.model}` : ""}
          {meta.redacted ? " · emails and phone numbers masked" : ""}
        </span>
      </p>
    </section>
  );
}
