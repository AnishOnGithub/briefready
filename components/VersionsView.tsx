"use client";

import { FileCheck2 } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { BriefVersion, ReviewItem, VersionItem } from "@/lib/types";
import { diffVersions, newVersion, type VersionDiff } from "@/lib/versions";
import { Badge, EmptyState } from "./ui/bits";
import { AgreeButton } from "./AgreeButton";

interface Props {
  versions: BriefVersion[];
  items: ReviewItem[];
  /** Agreed as not included, right now. */
  out: VersionItem[];
  agreedNow: boolean;
  canAgree: boolean;
  onAgree: () => void;
}

export function VersionsView({ versions, items, out, agreedNow, canAgree, onAgree }: Props) {
  const last = versions.at(-1);
  if (!last)
    return (
      <EmptyState icon={<FileCheck2 size={16} aria-hidden />} title="Nothing agreed yet">
        When the client accepts the brief, mark it as agreed. BriefReady keeps that version and compares every later message with it.
        <AgreeButton ready={canAgree} className="mt-3" onClick={onAgree}>
          Mark brief as agreed
        </AgreeButton>
      </EmptyState>
    );
  const current = agreedNow ? null : diffVersions(last, newVersion(items, versions, 0, out));

  return (
    <ol className="space-y-5">
      {current && (
        <li>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-14 font-semibold">Now</h3>
            <span className="text-13 text-muted">not agreed yet</span>
            <AgreeButton ready={canAgree} className="ml-auto" onClick={onAgree}>
              Agree as version {last.v + 1}
            </AgreeButton>
          </div>
          <DiffView diff={current} />
        </li>
      )}
      {[...versions].reverse().map((v) => {
        const before = versions.find((x) => x.v === v.v - 1);
        return (
          <li key={v.v} className={current || v.v !== last.v ? "border-t border-line pt-4" : ""}>
            <div className="mb-2 flex flex-wrap items-baseline gap-2">
              <h3 className="text-14 font-semibold">Version {v.v}</h3>
              <span className="text-13 text-muted">
                agreed <When at={v.at} />
              </span>
            </div>
            {before && <DiffView diff={diffVersions(before, v)} />}
            <details className="text-13">
              <summary className="cursor-pointer rounded-mark py-1 text-muted hover:text-fg">
                {v.items.length === 1 ? "1 agreed point" : `${v.items.length} agreed points`}
              </summary>
              <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-field">
                {v.items.map((i) => (
                  <li key={i.id}>{i.text}</li>
                ))}
              </ul>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

const never = () => () => {};
/** The reader's own time and format. Empty on the server, which knows neither. */
function When({ at }: { at: number }) {
  const text = useSyncExternalStore(never, () => new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }), () => "");
  return <time dateTime={new Date(at).toISOString()}>{text}</time>;
}

function DiffView({ diff }: { diff: VersionDiff }) {
  if (diff.added.length + diff.changed.length + diff.removed.length === 0) return <p className="mb-2 text-13 text-muted">No differences.</p>;
  const line = (i: VersionItem) => <li key={i.id}>{i.text}</li>;
  return (
    <dl className="mb-2 space-y-2 text-13">
      {diff.added.length > 0 && <DiffPart tone="confirmed" name="Added">{diff.added.map(line)}</DiffPart>}
      {diff.changed.length > 0 && (
        <DiffPart tone="unclear" name="Changed">
          {diff.changed.map(({ before, after }) => (
            <li key={after.id}>
              <del className="text-muted no-underline">{before.text}</del> <span aria-label="became">→</span> <ins className="no-underline">{after.text}</ins>
            </li>
          ))}
        </DiffPart>
      )}
      {diff.removed.length > 0 && <DiffPart tone="missing" name="Removed">{diff.removed.map(line)}</DiffPart>}
    </dl>
  );
}

function DiffPart({ tone, name, children }: { tone: "confirmed" | "unclear" | "missing"; name: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5.25rem_1fr] gap-2">
      <dt>
        <Badge tone={tone}>{name}</Badge>
      </dt>
      <dd>
        <ul className="space-y-1">{children}</ul>
      </dd>
    </div>
  );
}
