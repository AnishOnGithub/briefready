import { z } from "zod";
import { getChecklist } from "./checklists";
import { localStore } from "./local-store";
import { verifyQuotes } from "./quote-check";
import { CategorySchema, OwnTopicSchema, PROJECT_TYPES, ProjectTypeSchema } from "./schemas";
import type { ProjectType, ReviewItem, Sources } from "./types";

/**
 * "My checklist": the user's own standard points, kept in this browser. In every matching review they
 * are added like the built-in ones. They run only here, after the review; the server never sees them.
 */
export const MAX_OWN = 30;
export const OwnItemSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,30}$/),
  title: z.string().trim().min(1).max(80),
  question: z.string().trim().max(160),
  category: CategorySchema,
  types: z.array(ProjectTypeSchema).min(1).max(PROJECT_TYPES.length),
  blocks: z.boolean(),
  /** The examples start switched off: nobody's review gets a point they did not ask for. */
  on: z.boolean(),
});
export type OwnItem = z.infer<typeof OwnItemSchema>;

const ALL = [...PROJECT_TYPES];
export const EXAMPLES: OwnItem[] = [
  { id: "ex-gst", title: "GST invoice needed?", question: "Do you need a GST invoice for this work?", category: "budget", types: ALL, blocks: false, on: false },
  { id: "ex-domain", title: "Who renews the domain?", question: "Who will renew the domain name each year, you or us?", category: "technical", types: ["website", "online_store", "web_app"], blocks: false, on: false },
  { id: "ex-files", title: "Preferred way to share files?", question: "How would you like to share files with us, for example Google Drive or email?", category: "content_responsibilities", types: ALL, blocks: false, on: false },
];
export const ownStore = localStore<OwnItem[]>("briefready:checklist", z.array(OwnItemSchema).max(MAX_OWN), EXAMPLES);

const bare = (s: string) => s.trim().replace(/[?.!\s]+$/, "");
/** Always one question: the user's own, or the title when there is none. */
export const ownQuestion = (i: Pick<OwnItem, "title" | "question">) => `${bare(i.question) || bare(i.title)}?`;

const SMALL = new Set("a an the of for to in on at by with and or is are be do does did will would should can could we us you your our their this that it its need needed needs have has who what which how when where why any way ways preferred want wants".split(" "));
/** "invoices" and "invoice", "renews" and "renewal" count as one word. */
const stem = (w: string) => (w.length > 3 ? w.replace(/(?:ing|als?|ed|es|s)$/, "").replace(/e$/, "") : w);
const wordsOf = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !SMALL.has(w));
const stems = (s: string) => wordsOf(s).map(stem);

/** Every word of the title stands in one built-in topic: that topic already asks for it. */
export function builtInFor(title: string, type: ProjectType): string | undefined {
  const mine = stems(title);
  if (mine.length === 0) return undefined;
  return getChecklist(type).find((f) => {
    const theirs = new Set(stems(`${f.name} ${f.missing} ${f.question}`));
    return mine.every((w) => theirs.has(w));
  })?.missing;
}

/** The client's words that hold every word of the title, within one sentence. Shortest stretch. */
function mention(title: string, text: string): string | undefined {
  const mine = [...new Set(stems(title))];
  if (mine.length === 0) return undefined;
  for (const s of text.matchAll(/[^.!?\n]+/g)) {
    const at = [...s[0].matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ stem: stems(m[0])[0], start: m.index, end: m.index + m[0].length }));
    const hits = mine.map((w) => at.find((a) => a.stem === w));
    if (hits.some((h) => !h)) continue;
    return s[0].slice(Math.min(...hits.map((h) => h!.start)), Math.max(...hits.map((h) => h!.end))).slice(0, 200);
  }
}

const fieldOf = (id: string) => `own:${id}`;
const untouched = (i: ReviewItem) => i.own !== undefined && i.source === "checklist" && !i.changedFrom && !i.checkDone;

/**
 * Put the user's checklist into a review: points they changed or answered stay, the rest follow the
 * list as it is now. A topic the client named is Unclear, with their words, never Confirmed: only the
 * user can tell whether it was answered.
 */
export function mergeOwn(items: ReviewItem[], type: ProjectType, list: OwnItem[], sources: Sources, dismissed: ReadonlySet<string> = new Set()): ReviewItem[] {
  const kept = items.filter((i) => !untouched(i));
  const settled = new Set(kept.map((i) => i.checklistField));
  const seen = new Set<string>();
  const added: ReviewItem[] = [];
  for (const o of list) {
    const field = fieldOf(o.id);
    const name = bare(o.title);
    if (!o.on || !o.types.includes(type) || settled.has(field) || dismissed.has(field) || seen.has(name.toLowerCase()) || builtInFor(o.title, type)) continue;
    seen.add(name.toLowerCase());
    const inReply = mention(o.title, sources.reply ?? "");
    const quote = inReply ?? mention(o.title, sources.request);
    added.push({
      id: `own-${o.id}`,
      category: o.category,
      label: quote ? "unclear" : "missing",
      text: o.title.trim(),
      reason: quote ? "Mentioned, but check what the client means" : "On your checklist, and not mentioned in the request",
      source: "checklist",
      checklistField: field,
      own: OwnTopicSchema.parse({ name, question: ownQuestion(o), blocks: o.blocks }),
      ...(quote ? { quote, origin: inReply ? ("reply" as const) : ("request" as const) } : {}),
    });
  }
  return [...kept, ...verifyQuotes(added, sources).items];
}

const FileSchema = z.object({ briefready: z.literal("checklist"), v: z.literal(1), items: z.array(OwnItemSchema).max(MAX_OWN) });
export const exportOwn = (items: OwnItem[]) => JSON.stringify({ briefready: "checklist", v: 1, items }, null, 2);

/** Add the points of an exported file. One with a title that is already there is left out. */
export function importOwn(raw: string, current: OwnItem[]): { items: OwnItem[]; added: number; skipped: number } | { problem: string } {
  let parsed;
  try {
    parsed = FileSchema.safeParse(JSON.parse(raw));
  } catch {
    parsed = undefined;
  }
  if (!parsed?.success) return { problem: "This is not a checklist exported from BriefReady." };
  const items = [...current];
  for (const i of parsed.data.items) {
    if (items.length >= MAX_OWN) break;
    if (items.some((c) => bare(c.title).toLowerCase() === bare(i.title).toLowerCase())) continue;
    items.push(items.some((c) => c.id === i.id) ? { ...i, id: newOwnId(items) } : i);
  }
  const added = items.length - current.length;
  return { items, added, skipped: parsed.data.items.length - added };
}

export function newOwnId(items: Pick<OwnItem, "id">[]): string {
  for (let n = items.length + 1; ; n++) if (!items.some((i) => i.id === `my-${n}`)) return `my-${n}`;
}
