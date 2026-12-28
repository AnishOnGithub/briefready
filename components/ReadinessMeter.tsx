"use client";

import { ScanSearch, ShieldCheck } from "lucide-react";
import { PROJECT_TYPE_NAMES } from "@/lib/categories";
import { EVAL_URL } from "@/lib/links";
import { PROJECT_TYPES } from "@/lib/schemas";
import type { Readiness } from "@/lib/readiness";
import type { AnalysisResult, Label, ProjectType } from "@/lib/types";
import type { CSSProperties } from "react";
import { LABEL_META } from "./LabelBadge";
import { Select } from "./ui/field";

interface Props {
  readiness: Readiness;
  meta: AnalysisResult["meta"];
  hasReply?: boolean;
  thread?: boolean;
  projectType: ProjectType;
  onProjectTypeChange: (t: ProjectType) => void;
  /** Bring the flagged points to the top. */
  onShowChecks: () => void;
  /** How the app was tested. Hidden when there is no evaluation to quote. */
  proof?: string;
}

/** What each label means, in the reader's terms. Shared with the review sections. */
export const LABEL_MEANING: Record<Label, { title: string; short: string; long: string }> = {
  missing: { title: "Missing", short: "not mentioned", long: "The request doesn’t mention these. You’ll need to ask." },
  unclear: { title: "Unclear", short: "too vague to price", long: "Mentioned, but too vague to price. Check what the client means." },
  confirmed: { title: "Confirmed", short: "stated clearly", long: "Stated clearly by the client, or confirmed by you. These go into the draft brief." },
};

export function ReadinessMeter({ readiness: r, meta, hasReply, thread, projectType, onProjectTypeChange, onShowChecks, proof }: Props) {
  const pct = (n: number) => (r.total === 0 ? 0 : (n / r.total) * 100);
  const tone = r.level === "not_ready" ? "text-missing" : r.level === "ready_to_quote" ? "text-unclear" : "text-confirmed";
  const counts: Record<Label, number> = { missing: r.missing, unclear: r.unclear, confirmed: r.confirmed };

  return (
    <section aria-label="Brief readiness" className="rounded-card border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1">
          <h2 className={`text-20 font-semibold ${tone}`}>{r.headline}</h2>
          <p className="mt-1 max-w-prose text-14 text-muted">{r.detail}</p>
        </div>
        <p className="shrink-0 text-right">
          <span className="count-up text-28 font-semibold" style={{ "--pct": r.percent } as CSSProperties} aria-hidden />
          <span className="sr-only">{r.percent}%</span>
          <span className="block text-12 text-muted">of points confirmed</span>
        </p>
      </div>

      <div
        className="mt-4 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-subtle"
        role="img"
        aria-label={`${r.confirmed} confirmed, ${r.unclear} unclear, ${r.missing} missing`}
      >
        <div className="bg-confirmed transition-[width] duration-200" style={{ width: `${pct(r.confirmed)}%` }} />
        <div className="bg-unclear-solid transition-[width] duration-200" style={{ width: `${pct(r.unclear)}%` }} />
        <div className="bg-missing transition-[width] duration-200" style={{ width: `${pct(r.missing)}%` }} />
      </div>

      {/* Legend that explains each colour and jumps to its section */}
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {(["confirmed", "unclear", "missing"] as Label[]).map((l) => {
          const { Icon, text } = LABEL_META[l];
          return (
            <li key={l}>
              <a href={`#status-${l}`} className="group block rounded-control text-14">
                <span className={`flex items-center gap-1.5 font-medium ${text}`}>
                  <Icon size={15} aria-hidden strokeWidth={2.2} className="shrink-0" />
                  <span className="font-mono font-medium">{counts[l]}</span>
                  <span className="group-hover:underline">{LABEL_MEANING[l].title.toLowerCase()}</span>
                </span>
                <span className="block pl-[21px] text-12 text-muted">{LABEL_MEANING[l].short}</span>
              </a>
            </li>
          );
        })}
      </ul>

      {(r.blockers > 0 || r.toCheck > 0) && (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          {r.blockers > 0 && <span className="font-medium">{r.blockers === 1 ? "1 blocks the quote" : `${r.blockers} block the quote`}</span>}
          {r.toCheck > 0 && (
        <button type="button" onClick={onShowChecks} className="flex items-center gap-1.5 rounded-control text-14 font-medium text-accent hover:underline">
          <ScanSearch size={15} aria-hidden /> {r.toCheck === 1 ? "1 point to check" : `${r.toCheck} points to check`}
        </button>
          )}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3 text-13 text-muted">
        <div>
          <p className="flex items-center gap-1.5">
            <ShieldCheck size={13} aria-hidden className={meta.verifiedQuotes === meta.totalQuotes ? "text-confirmed" : "text-unclear"} />
            <span>
              {meta.verifiedQuotes} of {meta.totalQuotes} quotes verified in {thread ? "the client’s messages" : hasReply ? "the request and reply" : "your request"}
              {meta.mode === "full" && meta.model ? ` · analysed by ${meta.model}` : ""}
              {meta.redacted ? " · emails and phone numbers masked" : ""}
            </span>
          </p>
          {proof && (
            <p className="mt-0.5 text-12">
              <a href={EVAL_URL} target="_blank" rel="noreferrer" className="underline decoration-field underline-offset-2 hover:text-fg">
                {proof}
              </a>
            </p>
          )}
        </div>
        <label className="flex items-center gap-2">
          Project type
          <Select
            value={projectType}
            onChange={(e) => onProjectTypeChange(e.target.value as ProjectType)}
          >
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {PROJECT_TYPE_NAMES[t]}
              </option>
            ))}
          </Select>
        </label>
      </div>
    </section>
  );
}
