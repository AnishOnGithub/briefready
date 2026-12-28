import { useSyncExternalStore } from "react";
import { z } from "zod";
import { ADDED_BY_YOU, BY_YOU, type DraftBrief } from "./brief";
import { localStore } from "./local-store";

/** The user's own details, for the header and footer of a printed or downloaded brief. In this browser only. */
export const MAX_LOGO_KB = 200;
const line = z.string().max(120);
export const DetailsSchema = z.object({
  name: line,
  business: line,
  /** Email or phone, as the user wants the client to see it. */
  contact: line,
  website: line,
  /** A data URL. Shown only inside <img>, where a script in an SVG never runs. */
  logo: z
    .string()
    .max(Math.ceil((MAX_LOGO_KB * 1024 * 4) / 3) + 100)
    .regex(/^data:image\/(?:png|svg\+xml);base64,[A-Za-z0-9+/=]+$/)
    .optional(),
});
export type Details = z.infer<typeof DetailsSchema>;
export const NO_DETAILS: Details = { name: "", business: "", contact: "", website: "" };
export const details = localStore<Details>("briefready:details", DetailsSchema, NO_DETAILS);
export const useDetails = () => useSyncExternalStore(details.subscribe, details.read, details.empty);

const filled = (...parts: string[]) => parts.map((p) => p.trim()).filter(Boolean);
export interface Letterhead {
  logo?: string;
  /** What the logo says, for those who can't see it. */
  title: string;
  subtitle: string;
  client: string;
  date: string;
  footer: string;
}
/** Header and footer of an export, or null when there is nothing to put in them: then it stays as plain as before. */
export function letterhead(d: Details, clientName: string | undefined, today: Date): Letterhead | null {
  const [title = "", subtitle = ""] = filled(d.business, d.name);
  const client = clientName?.trim() ?? "";
  if (!title && !client && !d.logo && filled(d.contact, d.website).length === 0) return null;
  return {
    logo: d.logo,
    title,
    subtitle,
    client,
    date: today.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
    footer: filled(title, d.contact, d.website).join(" · "),
  };
}

/** "Added by you" is right on the user's screen. On paper or in a link the reader is the client, so it names the sender. */
export const nameSender = (text: string, who: string) => text.replaceAll(ADDED_BY_YOU, `(added by ${who})`).replaceAll(BY_YOU, `(confirmed by ${who})`);
export const briefFor = (brief: DraftBrief, who: string): DraftBrief => ({
  ...brief,
  summary: nameSender(brief.summary, who),
  sections: brief.sections.map((s) => ({ ...s, rows: s.rows.map((r) => ({ ...r, values: r.values.map((v) => nameSender(v, who)) })) })),
});

/** What the user typed is text, also where Markdown would read it as something else. */
const plain = (s: string) => s.replace(/[\\`*_[\]<>#|]/g, "\\$&");

/** The brief with its header and footer. The logo's data stands at the very end, where nobody has to scroll past it. */
export function withLetterhead(markdown: string, h: Letterhead | null): string {
  if (!h) return markdown;
  const head = [
    ...(h.logo ? [`![${plain(h.title || "Logo")}][logo]`] : []),
    ...(h.title ? [[`**${plain(h.title)}**`, ...(h.subtitle ? [plain(h.subtitle)] : [])].join(" · ")] : []),
    `${h.client ? `Prepared for **${plain(h.client)}** · ` : ""}${h.date}`,
  ];
  return [head.join("\n\n"), "---", h.title ? nameSender(markdown, plain(h.title)) : markdown, ...(h.footer ? ["---", plain(h.footer)] : []), ...(h.logo ? [`[logo]: ${h.logo}`] : [])].join("\n\n");
}

/** Read a logo file. Says what is wrong with it, if anything is. */
export async function readLogo(file: File): Promise<{ logo: string } | { problem: string }> {
  if (file.type !== "image/png" && file.type !== "image/svg+xml") return { problem: "Use a PNG or SVG file." };
  if (file.size > MAX_LOGO_KB * 1024) return { problem: `This file is ${Math.ceil(file.size / 1024)} KB. The limit is ${MAX_LOGO_KB} KB.` };
  const logo = await new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  }).catch(() => "");
  const shows = await new Promise<boolean>((done) => {
    const img = new Image();
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = logo;
  });
  return shows && DetailsSchema.shape.logo.safeParse(logo).success ? { logo } : { problem: "This file can’t be shown as an image." };
}
