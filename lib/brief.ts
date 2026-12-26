import { CATEGORY_NAMES, CATEGORY_ORDER, PRIORITY_NAMES, PROJECT_TYPE_NAMES } from "./categories";
import { getChecklist } from "./checklists";
import { itemCoversField } from "./merge";
import type { Category, ClientQuestion, Priority, ProjectType, ReviewItem } from "./types";

/** Shown wherever a field has no Confirmed value. Never replaced by a default. */
export const TBC = "To be confirmed";

export interface BriefRow {
  label: string;
  /** The checklist topic of the row, if it has one. */
  field?: string;
  /** Confirmed values only. Empty = To be confirmed. */
  values: string[];
  itemIds: string[];
}
export interface BriefSection {
  category: Category;
  title: string;
  rows: BriefRow[];
}
export interface DraftBrief {
  title: string;
  projectType: ProjectType;
  summary: string;
  sections: BriefSection[];
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const confirmedOnly = (items: ReviewItem[]) => items.filter((i) => i.label === "confirmed");

/** True when the user, not the client's words, made this point Confirmed. */
export const confirmedByUser = (i: ReviewItem) =>
  i.label === "confirmed" && (i.source === "user" || (i.changedFrom !== undefined && i.changedFrom.label !== "confirmed"));

export const BY_YOU = "(confirmed by you)";
export const ADDED_BY_YOU = "(added by you)";

/** A confirmed point as it appears in outputs: marked when the user, not the client, confirmed it. */
export const briefText = (i: ReviewItem) => (confirmedByUser(i) ? `${i.text.replace(/[.]+$/, "")} ${i.source === "user" ? ADDED_BY_YOU : BY_YOU}` : i.text);

/**
 * One neutral sentence built only from Confirmed items. Code, not the model, writes it,
 * so it can never contain an assumption.
 */
export function buildSummary(items: ReviewItem[], type: ProjectType): string {
  const c = confirmedOnly(items);
  if (c.length === 0) return `${PROJECT_TYPE_NAMES[type]} request with no confirmed details yet.`;
  const pick = (cat: Category, n: number) => c.filter((i) => i.category === cat).slice(0, n);
  const main = [...pick("deliverables", 2), ...pick("features", 2), ...pick("timeline", 1), ...pick("budget", 1)];
  const shown = main.length > 0 ? main : c.slice(0, 2);
  const rest = c.length - shown.length;
  return `${PROJECT_TYPE_NAMES[type]} request. Confirmed so far: ${shown.map((i) => briefText(i).replace(/[.]+$/, "")).join("; ")}${rest > 0 ? ` (+${rest} more)` : ""}.`;
}

/**
 * Draft brief: built ONLY from Confirmed items. Every checklist field without a
 * confirmed value shows "To be confirmed".
 */
export function buildBrief(items: ReviewItem[], type: ProjectType): DraftBrief {
  const confirmed = confirmedOnly(items);
  const fields = getChecklist(type);
  const used = new Set<string>();

  const sections: BriefSection[] = CATEGORY_ORDER.map((category) => {
    const rows: BriefRow[] = [];
    for (const field of fields.filter((f) => f.category === category)) {
      const hits = confirmed.filter((i) => !used.has(i.id) && itemCoversField(i, field));
      hits.forEach((h) => used.add(h.id));
      const label = cap(field.name);
      // "Platforms | iOS and Android", not "Platforms | Platforms: iOS and Android".
      const value = (h: ReviewItem) => (briefText(h).startsWith(`${label}: `) ? cap(briefText(h).slice(label.length + 2)) : briefText(h));
      rows.push({ label, field: field.key, values: hits.map(value), itemIds: hits.map((h) => h.id) });
    }
    const rest = confirmed.filter((i) => i.category === category && !used.has(i.id));
    rest.forEach((h) => used.add(h.id));
    if (rest.length > 0) rows.push({ label: rows.length > 0 ? "Also confirmed" : "Confirmed", values: rest.map(briefText), itemIds: rest.map((r) => r.id) });
    if (rows.length === 0) rows.push({ label: "Details", values: [], itemIds: [] });
    return { category, title: CATEGORY_NAMES[category], rows };
  });

  return {
    title: `Draft project brief: ${PROJECT_TYPE_NAMES[type].toLowerCase()}`,
    projectType: type,
    summary: buildSummary(items, type),
    sections,
  };
}

export type TextFormat = "markdown" | "plain";

export function briefToText(brief: DraftBrief, format: TextFormat): string {
  const md = format === "markdown";
  const lines: string[] = [];
  lines.push(md ? `# ${brief.title}` : brief.title.toUpperCase());
  lines.push("");
  lines.push(md ? `_Draft for review. Built only from confirmed points; anything else is marked "${TBC}"._` : `Draft for review. Built only from confirmed points; anything else is marked "${TBC}".`);
  lines.push("");
  lines.push(brief.summary);
  for (const s of brief.sections) {
    lines.push("");
    lines.push(md ? `## ${s.title}` : s.title);
    if (!md) lines.push("-".repeat(s.title.length));
    for (const r of s.rows) {
      if (r.values.length <= 1) {
        lines.push(`- ${md ? `**${r.label}:**` : `${r.label}:`} ${r.values[0] ?? TBC}`);
      } else {
        lines.push(`- ${md ? `**${r.label}:**` : `${r.label}:`}`);
        r.values.forEach((v) => lines.push(`  - ${v}`));
      }
    }
  }
  return lines.join("\n");
}

/** Deliverables checklist: confirmed deliverables and features, as checkboxes. */
export function buildChecklist(items: ReviewItem[]): { category: Category; title: string; entries: ReviewItem[] }[] {
  const c = confirmedOnly(items);
  return (["deliverables", "features"] as Category[]).map((category) => ({
    category,
    title: CATEGORY_NAMES[category],
    entries: c.filter((i) => i.category === category),
  }));
}

export function checklistToText(groups: ReturnType<typeof buildChecklist>, format: TextFormat): string {
  const md = format === "markdown";
  const lines: string[] = [md ? "# Deliverables checklist" : "DELIVERABLES CHECKLIST", ""];
  for (const g of groups) {
    lines.push(md ? `## ${g.title}` : g.title);
    if (g.entries.length === 0) lines.push(md ? `- [ ] ${TBC}` : `[ ] ${TBC}`);
    g.entries.forEach((e) => lines.push(md ? `- [ ] ${briefText(e)}` : `[ ] ${briefText(e)}`));
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}

export function questionsToText(questions: ClientQuestion[], format: TextFormat): string {
  const md = format === "markdown";
  const lines: string[] = [md ? "# Questions for the client" : "QUESTIONS FOR THE CLIENT", ""];
  if (questions.length === 0) lines.push("No open questions.");
  questions.forEach((q, i) => lines.push(`${i + 1}. ${q.text} ${md ? `_(P${q.priority} · ${PRIORITY_NAMES[q.priority]})_` : `(P${q.priority}: ${PRIORITY_NAMES[q.priority]})`}`));
  return lines.join("\n");
}

export type Tone = "friendly" | "formal";

const GROUP_INTRO: Record<Priority, Record<Tone, string>> = {
  1: { friendly: "To put a quote together:", formal: "To prepare an accurate quote:" },
  2: { friendly: "Before we get started:", formal: "Before work can begin:" },
  3: { friendly: "And if you have a moment:", formal: "Finally, if convenient:" },
};

/** "Copy as message": greeting, numbered questions, sign-off. Ready to paste into email or chat. */
export function questionsToMessage(questions: ClientQuestion[], tone: Tone): string {
  const lines: string[] = [];
  if (tone === "friendly") {
    lines.push("Hi there,", "", "Thanks so much for getting in touch, the project sounds great! A few quick questions so I can get this right:");
  } else {
    lines.push("Hello,", "", "Thank you for your project request. To make sure the proposal matches your needs, could you please answer the following questions?");
  }
  let n = 1;
  for (const p of [1, 2, 3] as Priority[]) {
    const qs = questions.filter((q) => q.priority === p);
    if (qs.length === 0) continue;
    lines.push("", GROUP_INTRO[p][tone]);
    qs.forEach((q) => lines.push(`${n++}. ${q.text}`));
  }
  lines.push("");
  lines.push(tone === "friendly" ? "Thanks, and speak soon!" : "Thank you in advance. I look forward to hearing from you.\n\nKind regards,");
  return lines.join("\n");
}

export function allToText(brief: DraftBrief, items: ReviewItem[], questions: ClientQuestion[], format: TextFormat): string {
  return [briefToText(brief, format), checklistToText(buildChecklist(items), format), questionsToText(questions, format)].join("\n\n");
}
