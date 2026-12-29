import { CATEGORY_NAMES, CATEGORY_ORDER, PRIORITY_NAMES, PROJECT_TYPE_NAMES } from "./categories";
import { getChecklist } from "./checklists";
import type { Exclusion } from "./exclusions";
import { itemCoversField } from "./merge";
import { openPoint, openText, saysNothing, type OpenPoint } from "./open-point";
import { lowerFirst } from "./settled";
import type { Category, ClientQuestion, Priority, ProjectType, ReviewItem } from "./types";

/** Under the title, on screen and in every export. */
export const BRIEF_NOTE = "Built from confirmed points. Unclear points are shown with what to confirm.";

/** Shown wherever the client said nothing. Never replaced by a default. */
export const TBC = "To be confirmed";

export interface BriefRow {
  label: string;
  /** The checklist topic of the row, if it has one. */
  field?: string;
  /** Confirmed values only. */
  values: string[];
  itemIds: string[];
  /** Unclear points: said, but not final. With no values either, the row is To be confirmed. */
  open: OpenPoint[];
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
  /** What clients often assume is included, in its own section after the others. */
  exclusions: Exclusion[];
}

export const EXCLUSIONS_TITLE = "Out of scope (confirm with client)";
/** Undecided ones are questions, never statements. */
export const exclusionText = (e: Exclusion) => (e.status === "out" ? `Not included: ${e.text}` : `To confirm: is ${lowerFirst(e.text)} included?`);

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
  const pick = (cat: Category, n: number) => c.filter((i) => i.category === cat && !i.owned).slice(0, n);
  const main = [...pick("deliverables", 2), ...pick("features", 2), ...pick("timeline", 1), ...pick("budget", 1)];
  const shown = main.length > 0 ? main : c.slice(0, 2);
  const rest = c.length - shown.length;
  return `${PROJECT_TYPE_NAMES[type]} request. Confirmed so far: ${shown.map((i) => briefText(i).replace(/[.]+$/, "")).join("; ")}${rest > 0 ? ` (+${rest} more)` : ""}.`;
}

/**
 * Draft brief: Confirmed items as they are, Unclear ones with what is still to be confirmed. A
 * checklist topic the client said nothing about shows "To be confirmed".
 */
export function buildBrief(items: ReviewItem[], type: ProjectType, exclusions: Exclusion[] = []): DraftBrief {
  const confirmed = confirmedOnly(items);
  const unclear = items.filter((i) => i.label === "unclear" && !saysNothing(i));
  const fields = getChecklist(type);
  const used = new Set<string>();

  const sections: BriefSection[] = CATEGORY_ORDER.map((category) => {
    const rows: BriefRow[] = [];
    for (const field of fields.filter((f) => f.category === category)) {
      const hits = confirmed.filter((i) => !used.has(i.id) && itemCoversField(i, field));
      const open = unclear.filter((i) => !used.has(i.id) && itemCoversField(i, field));
      [...hits, ...open].forEach((h) => used.add(h.id));
      const label = cap(field.name);
      // "Platforms | iOS and Android", not "Platforms | Platforms: iOS and Android".
      const named = [`${label}: `, ...(field.key === "budget" ? ["Budget: "] : [])];
      const value = (h: ReviewItem) => {
        const text = briefText(h);
        const name = named.find((n) => text.startsWith(n));
        return name ? cap(text.slice(name.length)) : text;
      };
      rows.push({ label, field: field.key, values: hits.map(value), itemIds: hits.map((h) => h.id), open: open.map(openPoint) });
    }
    // The user's own checklist, one row for each of its topics.
    const mine = items.filter((i) => i.own && i.category === category && !used.has(i.id));
    for (const field of new Set(mine.map((i) => i.checklistField))) {
      const about = mine.filter((i) => i.checklistField === field);
      about.forEach((i) => used.add(i.id));
      const name = cap(about[0].own!.name);
      const hits = about.filter((i) => i.label === "confirmed");
      rows.push({
        label: name,
        field,
        values: hits.map(briefText).map((t) => (t.startsWith(`${name}: `) ? cap(t.slice(name.length + 2)) : t)),
        itemIds: hits.map((i) => i.id),
        open: about.filter((i) => i.label === "unclear").map(openPoint),
      });
    }
    const rest = confirmed.filter((i) => i.category === category && !used.has(i.id));
    rest.forEach((h) => used.add(h.id));
    if (rest.length > 0) rows.push({ label: rows.length > 0 ? "Also confirmed" : "Confirmed", values: rest.map(briefText), itemIds: rest.map((r) => r.id), open: [] });
    const alsoOpen = unclear.filter((i) => i.category === category && !used.has(i.id));
    alsoOpen.forEach((h) => used.add(h.id));
    if (alsoOpen.length > 0) rows.push({ label: rows.length > 0 ? "Also mentioned" : "Mentioned", values: [], itemIds: [], open: alsoOpen.map(openPoint) });
    if (rows.length === 0) rows.push({ label: "Details", values: [], itemIds: [], open: [] });
    return { category, title: CATEGORY_NAMES[category], rows };
  });

  return {
    title: `Draft project brief: ${PROJECT_TYPE_NAMES[type].toLowerCase()}`,
    projectType: type,
    summary: buildSummary(items, type),
    sections,
    exclusions,
  };
}

export type TextFormat = "markdown" | "plain";

export function briefToText(brief: DraftBrief, format: TextFormat): string {
  const md = format === "markdown";
  const lines: string[] = [];
  const heading = (title: string) => lines.push("", md ? `## ${title}` : title, ...(md ? [] : ["-".repeat(title.length)]));
  lines.push(md ? `# ${brief.title}` : brief.title.toUpperCase());
  lines.push("");
  lines.push(md ? `_Draft for review. ${BRIEF_NOTE}_` : `Draft for review. ${BRIEF_NOTE}`);
  lines.push("");
  lines.push(brief.summary);
  for (const s of brief.sections) {
    heading(s.title);
    for (const r of s.rows) {
      const all = [...r.values, ...r.open.map((o) => (md ? `${o.value} · _to confirm: ${o.confirm}_` : openText(o)))];
      if (all.length <= 1) {
        lines.push(`- ${md ? `**${r.label}:**` : `${r.label}:`} ${all[0] ?? TBC}`);
      } else {
        lines.push(`- ${md ? `**${r.label}:**` : `${r.label}:`}`);
        all.forEach((v) => lines.push(`  - ${v}`));
      }
    }
  }
  if (brief.exclusions.length > 0) {
    heading(EXCLUSIONS_TITLE);
    brief.exclusions.forEach((e) => lines.push(`- ${exclusionText(e)}`));
  }
  return lines.join("\n");
}

/** Deliverables checklist: confirmed deliverables and features, as checkboxes. What the client does is not one. */
export function buildChecklist(items: ReviewItem[]): { category: Category; title: string; entries: ReviewItem[] }[] {
  const c = confirmedOnly(items).filter((i) => !i.owned);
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
