import { getChecklist, type ChecklistField } from "./checklists";
import { missingId } from "./ids";
import type { ProjectType, ReviewItem } from "./types";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9£$€ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const FEATURE_LIST = new Set(["features", "core_features"]);

/** A stated feature, whatever topic it was filed under. A bare "maybe" is not one. */
const isFeaturePoint = (i: ReviewItem) => i.label !== "missing" && !i.vague && !i.owned && (i.category === "features" || i.feature !== undefined);

/** Does this Confirmed/Unclear item settle (or at least mention) the checklist field? */
export function itemCoversField(item: ReviewItem, field: ChecklistField): boolean {
  if (item.checklistField || item.owned) return item.checklistField === field.key;
  // Keyword fallback only within the same category, so "managed by staff" can't cover the deadline.
  if (item.category !== field.category) return false;
  return field.match.test(`${item.text} ${item.quote ?? ""}`);
}

/** "Main goal", "Goal of the website", "Project purpose": the AI's own name for the checklist's main goal. */
const GOAL = String.raw`(?:goals?|purpose|aims?|objectives?)`;
const GOAL_POINT = new RegExp(String.raw`^(?:the )?(?:(?:main|overall|primary|business|project|website|site|app) ){0,2}${GOAL}(?: (?:and|&|/) ${GOAL})?(?: (?:of|for|behind) (?:the |this )?(?:project|website|site|app|platform|work))?[.]?$`, "i");
const missingGoal = (i: ReviewItem) => i.label === "missing" && i.source === "model" && !i.checklistField && GOAL_POINT.test(i.text.trim());
/** It becomes the checklist's own point. A store or a text has no such topic: what it is for is plain, and asking would push out a real question. */
const nameGoal = (i: ReviewItem, hasGoal: boolean): ReviewItem[] => (!missingGoal(i) ? [i] : hasGoal ? [{ ...i, checklistField: "purpose" }] : []);

/** Remove exact duplicates (same label, category and wording, or same quote span). Keeps the first. */
export function dedupeItems(items: ReviewItem[]): ReviewItem[] {
  const seen = new Set<string>();
  const out: ReviewItem[] = [];
  for (const it of items) {
    const keys = [`${it.label}|${it.category}|${norm(it.text)}`];
    if (it.span && it.label !== "missing") keys.push(`${it.label}|${it.origin ?? "request"}|${it.span.start}:${it.span.end}|${it.category}|${it.owned?.topic ?? ""}`); // "SEO and hosting hum khud karenge": two points, one quote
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
 * - "Core features" is never Missing next to a stated feature, whoever said so.
 * - Other model-found Missing items are kept; a checklist Missing item is not added if one already exists for that field.
 * - A Missing item for a field that is now covered (e.g. after the user re-labels something) is removed,
 *   but only if it came from the checklist; model and user items stay until the user deletes them.
 */
export function mergeChecklist(
  given: ReviewItem[],
  type: ProjectType,
  /** Checklist fields the user deleted: never re-added. */
  dismissed: ReadonlySet<string> = new Set(),
): ReviewItem[] {
  const items = given.flatMap((i) => nameGoal(i, getChecklist(type).some((f) => f.key === "purpose")));
  const fields = getChecklist(type).filter((f) => !dismissed.has(f.key));
  const fieldKeys = new Set(fields.map((f) => f.key));
  const present = items.filter((i) => i.label !== "missing");
  const hasFeature = present.some(isFeaturePoint);
  const isCovered = (field: ChecklistField) => (FEATURE_LIST.has(field.key) && hasFeature) || present.some((p) => itemCoversField(p, field));

  // Drop checklist items that belong to another project type (after the user changes the type)
  // or whose field is now covered.
  const kept = items.filter((i) => {
    if (i.label === "missing" && i.source === "model" && hasFeature && FEATURE_LIST.has(i.checklistField ?? "")) return false;
    // One point for the main goal: a stated one leaves no missing one.
    if (i.label === "missing" && i.source === "model" && i.checklistField === "purpose" && present.some((p) => p.checklistField === "purpose")) return false;
    if (i.source !== "checklist") return true;
    // The user's own checklist: one answer, wherever it came from, leaves no open point.
    if (i.own) return !(i.label === "missing" && present.some((p) => p.checklistField === i.checklistField));
    if (!i.checklistField || !fieldKeys.has(i.checklistField)) return false;
    const field = fields.find((f) => f.key === i.checklistField)!;
    return !isCovered(field);
  });

  const additions: ReviewItem[] = [];
  for (const field of fields) {
    if (isCovered(field)) continue;
    const alreadyMissing = kept.some(
      (i) => i.label === "missing" && (i.checklistField === field.key || (!i.checklistField && i.category === field.category && field.match.test(i.text))),
    );
    if (alreadyMissing) continue;
    additions.push({
      id: missingId(field.key),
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
