import { MAX_MESSAGES, MAX_THREAD_CHARS } from "./schemas";
import type { Message, MessageRange } from "./types";

/** Read a pasted conversation into messages: WhatsApp exports, email chains, "Client: / Me:" lines. */

export { MAX_MESSAGES, MAX_THREAD_CHARS };

export interface ParsedMessage extends Message {
  /** The writer as the export names them. */
  name?: string;
}
export interface ParsedThread {
  messages: ParsedMessage[];
  format: "whatsapp" | "email" | "labels" | "plain";
  /** Everyone who writes, in order of appearance. */
  names: string[];
  /** The name taken to be the user, when there is one. */
  me?: string;
  /** False when the split or the authors are a guess the user should look at. */
  sure: boolean;
}

interface Raw {
  name?: string;
  timestamp?: string;
  lines: string[];
}

const DATE = String.raw`\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}`;
const TIME = String.raw`\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:[\s\u202f]?[ap]\.?m\.?)?`;
const WA_BRACKET = new RegExp(String.raw`^[\u200e\u200f]?\[(${DATE},?\s+${TIME})\]\s+(.*)$`, "i");
const WA_DASH = new RegExp(String.raw`^[\u200e\u200f]?(${DATE},?\s+${TIME})\s+[-–]\s+(.*)$`, "i");
/** Lines WhatsApp writes itself, and placeholders for things that are not text. */
const NOT_A_MESSAGE = /^[\u200e\u200f]?(?:<[^>]*omitted>|(?:image|video|audio|sticker|gif|document|contact card) omitted|this message was (?:deleted|edited)|you deleted this message|null|missed (?:voice|video) call)\.?$/i;

function parseWhatsApp(text: string): Raw[] | null {
  const out: Raw[] = [];
  let seen = 0;
  let current: Raw | null = null;
  for (const line of text.split("\n")) {
    const m = line.match(WA_BRACKET) ?? line.match(WA_DASH);
    if (!m) {
      current?.lines.push(line);
      continue;
    }
    seen++;
    const said = m[2].match(/^([^:\n]{1,60}?):\s?(.*)$/);
    current = said ? { name: said[1].replace(/^[~\u200e\s]+/, "").trim(), timestamp: m[1], lines: [said[2]] } : null; // no name: a system line
    if (current) out.push(current);
  }
  return seen >= 2 || (seen === 1 && out.length === 1) ? out : null;
}

const HEADER = /^(?:from|sent|date|to|cc|subject|von|gesendet|an|betreff)\s?:\s?(.*)$/i;
const WROTE = /^(?:on|am|le)\b.{6,140}\b(?:wrote|schrieb|a écrit)\s?:\s*$/i;
const FORWARDED = /^-{2,}\s?(?:original message|forwarded message)\s?-{2,}$/i;
/** "Helen Ward <helen@example.org>" and "studio@example.com". */
const person = (s: string) => s.replace(/<[^>]*>|\[mailto:[^\]]*\]/g, "").replace(/["']/g, "").trim() || s.replace(/[<>]/g, "").trim();

function parseEmail(text: string): Raw[] | null {
  const lines = text.split("\n");
  const blocks: Raw[] = [{ lines: [] }];
  let headers = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/^(?:>\s?)+/, "");
    if (FORWARDED.test(line.trim())) continue;
    if (/^from\s?:/i.test(line) && lines.slice(i + 1, i + 5).some((l) => /^(?:>\s?)*(?:sent|date|to|subject)\s?:/i.test(l))) {
      const block: Raw = { name: person(line.replace(/^from\s?:\s?/i, "")), lines: [] };
      while (i + 1 < lines.length && HEADER.test(lines[i + 1].replace(/^(?:>\s?)+/, ""))) {
        i++;
        const h = lines[i].replace(/^(?:>\s?)+/, "");
        if (/^(?:sent|date)/i.test(h)) block.timestamp = h.replace(/^[^:]*:\s?/, "").trim();
      }
      blocks.push(block);
      headers++;
      continue;
    }
    if (WROTE.test(line.trim())) {
      const who = line.trim().match(/(?:,\s*)?([^,<>]+?)\s*(?:<[^>]*>)?\s*(?:wrote|schrieb|a écrit)\s?:$/i);
      blocks.push({ name: person(who?.[1] ?? "").replace(/^(?:at\s)?[\d:.\s]*(?:[ap]m)?\s*/i, "") || undefined, timestamp: line.trim().replace(/^on\s+/i, "").match(/^.*?\d{4}(?:,? (?:at )?[\d:]+(?:\s?[ap]m)?)?/i)?.[0], lines: [] });
      headers++;
      continue;
    }
    blocks[blocks.length - 1].lines.push(line);
  }
  if (headers === 0) return null;
  const written = blocks.filter((b) => b.lines.join("").trim());
  // Mail programs put the newest message on top.
  const times = written.map((b) => Date.parse(b.timestamp?.replace(/ at /, " ") ?? ""));
  const oldestFirst = times.length > 1 && times.every((t) => !Number.isNaN(t)) && times.every((t, i) => i === 0 || t >= times[i - 1]);
  const ordered = oldestFirst ? written : written.reverse();
  // Quoted history repeats earlier messages: keep each once.
  const squash = (b: Raw) => b.lines.join(" ").replace(/[>\s]+/g, " ").trim().toLowerCase();
  return ordered.filter((b, i) => !ordered.slice(0, i).some((e) => squash(e) === squash(b)));
}

const ME_LABEL = /^(?:me|myself|you|freelancer|designer|developer|studio|agency)$/i;
const CLIENT_LABEL = /^(?:client|customer|buyer|them)$/i;
const LABELLED = /^\s*(?:\*\*)?([A-Za-z][\w .'’-]{0,30}?)(?:\*\*)?\s?:(?:\*\*)?\s+(.*)$/;
/** "Budget: £900" is not somebody called Budget. */
const FIELD_NAME = /^(?:budget|deadline|name|email|phone|subject|date|note|ps|p\.s|pages?|timeline|time|platforms?|features?|goal|website|company|address|address|app|brief|project|colou?rs?|style|design|content|price|cost|scope|tone|audience|launch|hosting|domain)$/i;

function parseLabels(text: string): Raw[] | null {
  const lines = text.split("\n");
  const names = lines.flatMap((l) => l.match(LABELLED)?.[1] ?? []).filter((n) => !FIELD_NAME.test(n));
  const plain = names.some((n) => ME_LABEL.test(n) || CLIENT_LABEL.test(n));
  const repeated = new Set(names.filter((n, i) => names.indexOf(n) !== i));
  if (!plain && repeated.size === 0) return null;
  const speakers = plain && names.every((n) => ME_LABEL.test(n) || CLIENT_LABEL.test(n)) ? new Set(names) : new Set([...names.filter((n) => ME_LABEL.test(n) || CLIENT_LABEL.test(n)), ...(repeated.size ? names : [])]);
  const out: Raw[] = [];
  for (const line of lines) {
    const m = line.match(LABELLED);
    if (m && speakers.has(m[1])) out.push({ name: m[1], lines: [m[2]] });
    else if (out.length) out[out.length - 1].lines.push(line);
    else if (line.trim()) out.push({ lines: [line] });
  }
  return out;
}

const clean = (r: Raw) =>
  r.lines
    .filter((l) => !NOT_A_MESSAGE.test(l.trim()))
    .join("\n")
    .replace(/<this message was edited>/gi, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export function parseThread(raw: string, meName?: string): ParsedThread {
  const text = raw.replace(/\r\n?/g, "\n");
  const wa = parseWhatsApp(text);
  const labels = wa ? null : parseLabels(text);
  const email = wa ? null : parseEmail(text);
  const [format, found]: [ParsedThread["format"], Raw[]] = wa ? ["whatsapp", wa] : email ? ["email", email] : labels ? ["labels", labels] : ["plain", [{ lines: [text] }]];

  const written = found.map((r) => ({ ...r, text: clean(r) })).filter((r) => r.text);
  const names = [...new Set(written.map((r) => r.name).filter((n): n is string => Boolean(n)))];
  const labelled = names.find((n) => ME_LABEL.test(n));
  // The client usually writes first, so the second person is a fair guess for the user, and only a guess.
  const guess = names.length === 2 && !names.some((n) => CLIENT_LABEL.test(n)) ? names[1] : undefined;
  const me = names.find((n) => n === meName) ?? labelled ?? guess;
  const sure = format !== "plain" && (Boolean(names.find((n) => n === meName)) || Boolean(labelled) || names.some((n) => CLIENT_LABEL.test(n)));

  return {
    format,
    names,
    me,
    sure,
    messages: written.map((r, i) => ({ id: `m${i + 1}`, author: me !== undefined && r.name === me ? "me" : "client", ...(r.timestamp ? { timestamp: r.timestamp.slice(0, 60) } : {}), text: r.text, ...(r.name ? { name: r.name.slice(0, 80) } : {}) })),
  };
}

/* ------------------------------------------------------------------ */
/* Editing the split                                                    */
/* ------------------------------------------------------------------ */

const renumber = <T extends Message>(ms: T[]): T[] => ms.map((m, i) => ({ ...m, id: `m${i + 1}` }));

export const setAuthor = <T extends Message>(ms: T[], id: string, author: Message["author"]): T[] => ms.map((m) => (m.id === id ? { ...m, author } : m));

/** Join a message to the one before it, which keeps its author and time. */
export function mergeUp<T extends Message>(ms: T[], id: string): T[] {
  const i = ms.findIndex((m) => m.id === id);
  if (i < 1) return ms;
  return renumber([...ms.slice(0, i - 1), { ...ms[i - 1], text: `${ms[i - 1].text}\n${ms[i].text}` }, ...ms.slice(i + 1)]);
}

/** Split at a blank line, else at a line break, else after a sentence: the break nearest the middle. */
export function splitMessage<T extends Message>(ms: T[], id: string): T[] {
  const i = ms.findIndex((m) => m.id === id);
  if (i === -1) return ms;
  const { text } = ms[i];
  for (const re of [/\n\s*\n/g, /\n/g, /[.!?]\s+/g]) {
    const cuts = [...text.matchAll(re)].map((m) => m.index + m[0].length).filter((c) => text.slice(0, c).trim() && text.slice(c).trim());
    if (!cuts.length) continue;
    const at = cuts.sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
    return renumber([...ms.slice(0, i), { ...ms[i], text: text.slice(0, at).trim() }, { ...ms[i], text: text.slice(at).trim() }, ...ms.slice(i + 1)]);
  }
  return ms;
}
export const canSplit = (m: Message) => /\n|[.!?]\s+\S/.test(m.text.trim());

/** Why a conversation cannot be analysed as it is, in words for the user. */
export function threadProblem(ms: Message[]): string | undefined {
  const chars = ms.reduce((n, m) => n + m.text.length, 0);
  if (ms.length > MAX_MESSAGES) return `This conversation has ${ms.length} messages. The limit is ${MAX_MESSAGES}: remove or merge the oldest ones.`;
  if (chars > MAX_THREAD_CHARS) return `This conversation has ${chars.toLocaleString("en-GB")} characters. The limit is ${MAX_THREAD_CHARS.toLocaleString("en-GB")}: remove the parts that are not about the project.`;
  if (ms.length > 0 && !ms.some((m) => m.author === "client")) return "Every message is marked as yours. Mark the client’s messages as “Client”.";
  return undefined;
}

/* ------------------------------------------------------------------ */
/* One text to read quotes from                                         */
/* ------------------------------------------------------------------ */

/**
 * The client's messages as one text, and where each one sits in it. "Me" messages are left out:
 * they are context for the AI, never evidence of what the client asked for.
 */
export function threadSource(ms: Message[]): { text: string; ranges: MessageRange[] } {
  let text = "";
  const ranges: MessageRange[] = [];
  for (const m of ms) {
    if (m.author !== "client") continue;
    if (text) text += "\n\n";
    ranges.push({ id: m.id, start: text.length, end: text.length + m.text.length });
    text += m.text;
  }
  return { text, ranges };
}

/** "m4" reads as "message 4". */
export const messageNumber = (id: string) => Number(id.replace(/\D/g, ""));
