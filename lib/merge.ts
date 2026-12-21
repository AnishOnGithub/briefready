import { getChecklist, type ChecklistField } from "./checklists";
import type { ProjectType, ReviewItem } from "./types";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9£$€ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Does this Confirmed/Unclear item settle (or at least mention) the checklist field? */
export function itemCoversField(item: ReviewItem, field: ChecklistField): boolean {
  if (item.checklistField) return item.checklistField === field.key;
  // Keyword fallback only within the same category, so "managed by staff" can't cover the deadline.
  if (item.category !== field.category) return false;
  return field.match.test(`${item.text} ${item.quote ?? ""}`);
}

export function checklistMissingId(key: string): string {
  return `c-${key}`;
}

/** Remove exact duplicates (same label, category and wording, or same quote span). Keeps the first. */
export function dedupeItems(items: ReviewItem[]): ReviewItem[] {
  const seen = new Set<string>();
  const out: ReviewItem[] = [];
  for (const it of items) {
    const keys = [`${it.label}|${it.category}|${norm(it.text)}`];
    if (it.span && it.label !== "missing") keys.push(`${it.label}|${it.origin ?? "request"}|${it.span.start}:${it.span.end}|${it.category}`);
    if (it.label === "missing" && it.checklistField) keys.push(`missing-field|${it.checklistField}`);
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    out.push(it);
  }
  return out;
}

/**
 * Improvement 2: merge the project-type checklist into the review.
 * - Any checklist field not covered by a Confirmed/Unclear item becomes Missing.
 * - Model-found Missing items are kept; a checklist Missing item is not added if one already exists for that field.
 * - A Missing item for a field that is now covered (e.g. after the user re-labels something) is removed,
 *   but only if it came from the checklist; model and user items stay until the user deletes them.
 */
export function mergeChecklist(
  items: ReviewItem[],
  type: ProjectType,
  /** Checklist fields the user deleted: never re-added. */
  dismissed: ReadonlySet<string> = new Set(),
): ReviewItem[] {
  const fields = getChecklist(type).filter((f) => !dismissed.has(f.key));
  const fieldKeys = new Set(fields.map((f) => f.key));
  const present = items.filter((i) => i.label !== "missing");

  // Drop checklist items that belong to another project type (after the user changes the type)
  // or whose field is now covered.
  const kept = items.filter((i) => {
    if (i.source !== "checklist") return true;
    if (!i.checklistField || !fieldKeys.has(i.checklistField)) return false;
    const field = fields.find((f) => f.key === i.checklistField)!;
    return !present.some((p) => itemCoversField(p, field));
  });

  const additions: ReviewItem[] = [];
  for (const field of fields) {
    const covered = present.some((p) => itemCoversField(p, field));
    if (covered) continue;
    const alreadyMissing = kept.some(
      (i) => i.label === "missing" && (i.checklistField === field.key || (!i.checklistField && i.category === field.category && field.match.test(i.text))),
    );
    if (alreadyMissing) continue;
    additions.push({
      id: checklistMissingId(field.key),
      category: field.category,
      label: "missing",
      text: field.missing,
      reason: field.reason,
      source: "checklist",
      checklistField: field.key,
    });
  }
  return dedupeItems([...kept, ...additions]);
}
