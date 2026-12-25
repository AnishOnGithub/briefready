import { normalise } from "./quote-check";
import type { ReviewItem } from "./types";

/**
 * Stable point ids. A point is identified by what it is about (checklist field, feature or
 * category) and the words it came from, never by its position in the model's answer, so the
 * user's edits can follow it through a re-analysis or a reply merge.
 */
export function hash(s: string): string {
  // FNV-1a over two seeds: short, deterministic, and the same on server and browser.
  const run = (seed: number) => {
    let h = seed;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
    return (h >>> 0).toString(36);
  };
  return `${run(0x811c9dc5)}${run(0x1b873593)}`;
}

export const missingId = (field: string) => `c-${field}`;

export function stableId(i: Pick<ReviewItem, "label" | "checklistField" | "feature" | "category" | "text" | "quote" | "origin">): string {
  if (!i.quote) return i.checklistField ? missingId(i.checklistField) : `p-${hash(`missing|${i.category}|${normalise(i.text).text}`)}`;
  const topic = i.feature ?? i.checklistField ?? i.category;
  return `p-${hash(`${topic}|${i.origin ?? "request"}|${normalise(i.quote).text}`)}`;
}

/** Give every analysed point its stable id. Returns the old id -> new id map for question links. */
export function assignStableIds(items: ReviewItem[]): { items: ReviewItem[]; idMap: Map<string, string> } {
  const used = new Set<string>();
  const idMap = new Map<string, string>();
  const out = items.map((i) => {
    if (i.source === "user") return i;
    const base = stableId(i);
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    idMap.set(i.id, id);
    return { ...i, id };
  });
  return { items: out, idMap };
}
