"use client";

import { ShieldCheck } from "lucide-react";
import { PROJECT_TYPE_NAMES } from "@/lib/categories";
import { PROJECT_TYPES } from "@/lib/schemas";
import type { Readiness } from "@/lib/readiness";
import type { AnalysisResult, Label, ProjectType } from "@/lib/types";
import { LABEL_META } from "./LabelBadge";

interface Props {
  readiness: Readiness;
  meta: AnalysisResult["meta"];
  hasReply?: boolean;
  projectType: ProjectType;
  onProjectTypeChange: (t: ProjectType) => void;
}

/** What each label means, in the reader's terms. Shared with the review sections. */
export const LABEL_MEANING: Record<Label, { title: string; short: string; long: string }> = {
  missing: { title: "Missing", short: "not mentioned", long: "The request doesn’t mention these. You’ll need to ask." },
  unclear: { title: "Unclear", short: "too vague to price", long: "Mentioned, but too vague to price. Check what the client means." },
  confirmed: { title: "Confirmed", short: "stated clearly", long: "Stated clearly by the client, or confirmed by you. These go into the draft brief." },
};

export function ReadinessMeter({ readiness: r, meta, hasReply, projectType, onProjectTypeChange }: Props) {
  const pct = (n: number) => (r.total === 0 ? 0 : (n / r.total) * 100);
  const tone = r.level === "not_ready" ? "text-missing" : r.level === "ready_to_quote" ? "text-unclear" : "text-confirmed";
  const counts: Record<Label, number> = { missing: r.missing, unclear: r.unclear, confirmed: r.confirmed };

  return (
    <section aria-label="Brief readiness" className="rounded-sm border border-rule bg-paper-2 p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1">
          <h2 className={`font-serif text-2xl leading-tight ${tone}`}>{r.headline}</h2>
          <p className="mt-1 max-w-prose text-[0.95rem] leading-snug text-ink-2">{r.detail}</p>
        </div>
        <p className="shrink-0 text-right">
          <span className="font-serif text-3xl leading-none tabular-nums">{r.percent}%</span>
          <span className="block text-xs text-ink-3">of points confirmed</span>
        </p>
      </div>

      <div
        className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-paper-3"
        role="img"
        aria-label={`${r.confirmed} confirmed, ${r.unclear} unclear, ${r.missing} missing`}
      >
        <div className="bg-confirmed transition-[width] duration-500" style={{ width: `${pct(r.confirmed)}%` }} />
        <div className="bg-unclear-mark transition-[width] duration-500" style={{ width: `${pct(r.unclear)}%` }} />
        <div className="bg-missing transition-[width] duration-500" style={{ width: `${pct(r.missing)}%` }} />
      </div>

      {/* Legend that explains each colour and jumps to its section */}
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {(["confirmed", "unclear", "missing"] as Label[]).map((l) => {
          const { Icon, text } = LABEL_META[l];
          return (
            <li key={l}>
              <a href={`#status-${l}`} className="group block rounded-sm text-sm">
                <span className={`flex items-center gap-1.5 font-medium ${text}`}>
                  <Icon size={15} aria-hidden strokeWidth={2.2} className="shrink-0" />
                  <span className="font-semibold tabular-nums">{counts[l]}</span>
                  <span className="group-hover:underline">{LABEL_MEANING[l].title.toLowerCase()}</span>
                </span>
                <span className="block pl-[21px] text-xs text-ink-3">{LABEL_MEANING[l].short}</span>
              </a>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-rule pt-3 text-xs text-ink-3">
        <p className="flex items-center gap-1.5">
          <ShieldCheck size={13} aria-hidden className={meta.verifiedQuotes === meta.totalQuotes ? "text-confirmed" : "text-unclear"} />
          <span>
            {meta.verifiedQuotes} of {meta.totalQuotes} quotes verified in {hasReply ? "the request and reply" : "your request"}
            {meta.mode === "full" && meta.model ? ` · analysed by ${meta.model}` : ""}
            {meta.redacted ? " · emails and phone numbers masked" : ""}
          </span>
        </p>
        <label className="flex items-center gap-2">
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
    </section>
  );
}
