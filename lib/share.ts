import { z } from "zod";
import type { DraftBrief } from "./brief";
import { CATEGORY_NAMES } from "./categories";
import { briefFor } from "./details";
import { CategorySchema, ProjectTypeSchema } from "./schemas";
import type { ClientQuestion, ReviewItem } from "./types";

/**
 * A read-only brief inside its own link. Everything stands after the "#", which browsers keep to
 * themselves: it is in no request, so it reaches no server and no log. Nothing is stored anywhere.
 */
export const SHARE_PATH = "/brief";
/** Longer links get cut by some chat and email apps. */
export const LONG_LINK = 2000;
/** Beyond this no link is offered, and none is read. */
export const MAX_LINK = 60_000;
const MAX_TEXT = 400_000;

const text = z.string().max(500);
const SharedSchema = z.object({
  v: z.literal(1),
  /** Project type, title and summary of the brief. */
  p: ProjectTypeSchema,
  t: text,
  s: z.string().max(3000),
  /** Who sends it, and for whom. */
  by: text.optional(),
  to: text.optional(),
  /** Sections: topic, then rows of label, confirmed values and open points [what was said, what to confirm]. */
  b: z.array(z.tuple([CategorySchema, z.array(z.tuple([text, z.array(text).max(60), z.array(z.tuple([text, text])).max(60)])).max(80)])).max(20),
  /** Not included: 1. Still to confirm: 0. */
  x: z.array(z.tuple([text, z.union([z.literal(0), z.literal(1)])])).max(60),
  q: z.array(text).max(20),
  /** Only when the sender chose to: the request, and each point with the words behind it. */
  o: z.object({ text: z.string().max(100_000), quotes: z.array(z.tuple([text, text])).max(200) }).optional(),
});
type Packed = z.infer<typeof SharedSchema>;

export interface SharedBrief {
  brief: DraftBrief;
  questions: string[];
  by?: string;
  to?: string;
  original?: { text: string; quotes: [string, string][] };
}

export function pack(o: { brief: DraftBrief; questions: ClientQuestion[]; by?: string; to?: string; original?: { text: string; items: ReviewItem[] } }): Packed {
  const brief = briefFor(o.brief, o.by || "the sender");
  return {
    v: 1,
    p: brief.projectType,
    t: brief.title,
    s: brief.summary,
    ...(o.by ? { by: o.by } : {}),
    ...(o.to?.trim() ? { to: o.to.trim() } : {}),
    b: brief.sections.map((s) => [s.category, s.rows.map((r) => [r.label, r.values, r.open.map((p) => [p.value, p.confirm])])]),
    x: brief.exclusions.map((e) => [e.text, e.status === "out" ? 1 : 0]),
    q: o.questions.map((q) => q.text),
    ...(o.original ? { o: { text: o.original.text, quotes: o.original.items.filter((i) => i.quote && i.label !== "missing").map((i) => [i.text, i.quote!]) } } : {}),
  };
}

function unpack(d: Packed): SharedBrief {
  return {
    brief: {
      title: d.t,
      projectType: d.p,
      summary: d.s,
      sections: d.b.map(([category, rows]) => ({
        category,
        title: CATEGORY_NAMES[category],
        rows: rows.map(([label, values, open]) => ({ label, values, itemIds: [], open: open.map(([value, confirm], i) => ({ itemId: `${label}-${i}`, value, confirm, edit: "" })) })),
      })),
      exclusions: d.x.map(([t, out], i) => ({ id: `x${i}`, text: t, reason: "", by: "rules", status: out ? "out" : "open" })),
    },
    questions: d.q,
    by: d.by,
    to: d.to,
    original: d.o,
  };
}

const toBase64Url = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Read a stream to its end, or give up when it grows past `max`: a small link can unpack into a huge text. */
async function collect(stream: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new Error("too large");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const through = (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) => new Blob([bytes]).stream().pipeThrough(by);

/** The fragment of the link, or null when this browser can't compress or the brief is far too long. */
export async function encodeShared(d: Packed): Promise<string | null> {
  try {
    const packed = await collect(through(new TextEncoder().encode(JSON.stringify(d)), new CompressionStream("deflate-raw")), MAX_TEXT);
    const code = toBase64Url(packed);
    return code.length > MAX_LINK ? null : `#b=${code}`;
  } catch {
    return null;
  }
}

/** Anyone can write a link, so what it holds is checked like any other input, and shown as text only. */
export async function decodeShared(hash: string): Promise<SharedBrief | null> {
  const code = hash.match(/^#b=([A-Za-z0-9_-]+)$/)?.[1];
  if (!code || code.length > MAX_LINK) return null;
  try {
    const raw = await collect(through(fromBase64Url(code), new DecompressionStream("deflate-raw")), MAX_TEXT);
    return unpack(SharedSchema.parse(JSON.parse(new TextDecoder().decode(raw))));
  } catch {
    return null;
  }
}

/** What the client sends back: each question with its answer, ready for "Client replied?". */
export const answersText = (questions: string[], answers: string[]) =>
  questions
    .map((q, i) => ({ q, a: answers[i]?.trim() ?? "" }))
    .filter(({ a }) => a)
    .map(({ q, a }, i) => `${i + 1}. ${q}\n${a}`)
    .join("\n\n");
