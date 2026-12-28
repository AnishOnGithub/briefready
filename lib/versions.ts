import { isSingleAnswer } from "./carry-over";
import type { BriefVersion, ReviewItem, VersionItem } from "./types";

/** Agreed versions of the brief, and what changed between two of them. */

const snapshot = (i: ReviewItem): VersionItem => ({ id: i.id, category: i.category, text: i.text, quote: i.quote, checklistField: i.checklistField });

/** `out`: what was agreed not to be included (lib/exclusions.ts). */
export function newVersion(items: ReviewItem[], earlier: BriefVersion[], at: number, out: VersionItem[] = []): BriefVersion {
  return { v: (earlier.at(-1)?.v ?? 0) + 1, at, items: [...items.filter((i) => i.label === "confirmed").map(snapshot), ...out] };
}

export interface VersionDiff {
  added: VersionItem[];
  changed: Array<{ before: VersionItem; after: VersionItem }>;
  removed: VersionItem[];
}

export function diffVersions(a: BriefVersion, b: BriefVersion): VersionDiff {
  const changed: VersionDiff["changed"] = [];
  const added: VersionItem[] = [];
  const paired = new Set<string>();
  for (const after of b.items) {
    const before = a.items.find((x) => x.id === after.id) ?? (isSingleAnswer(after.checklistField) ? a.items.find((x) => x.checklistField === after.checklistField && !b.items.some((y) => y.id === x.id) && !paired.has(x.id)) : undefined);
    if (!before) added.push(after);
    else {
      paired.add(before.id);
      if (before.text !== after.text) changed.push({ before, after });
    }
  }
  return { added, changed, removed: a.items.filter((x) => !paired.has(x.id)) };
}

/** Has anything changed since the last agreement? Then there is something new to agree. */
export function sameAsLast(items: ReviewItem[], versions: BriefVersion[], out: VersionItem[] = []): boolean {
  const last = versions.at(-1);
  if (!last) return false;
  const d = diffVersions(last, newVersion(items, versions, 0, out));
  return d.added.length + d.changed.length + d.removed.length === 0;
}
