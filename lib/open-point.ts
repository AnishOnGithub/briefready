import { extractDates, longDate } from "./dates";
import { plainTitle } from "./hinglish";
import { extractMoney, knowsCurrency, moneyText } from "./money";
import type { ReviewItem } from "./types";
import { detectVagueTerms } from "./vague-terms";

/** An Unclear point as the brief shows it: what the client said, and what is still to be confirmed. */
export interface OpenPoint {
  itemId: string;
  value: string;
  /** Completes "to confirm: …". */
  confirm: string;
  /** What the fill-in field starts with. */
  edit: string;
}

const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const YEAR_ASSUMED = "(year assumed)";
/** "15 March 2027 (year assumed)": a year the client did not give is never shown as theirs. */
export const dateText = (d: { iso?: string; noYear?: boolean }) => `${longDate(d.iso!)}${d.noYear ? ` ${YEAR_ASSUMED}` : ""}`;

const quoted = (s: string) => `“${s.replace(/[“”"]/g, "").replace(/[.,;:!?]+$/, "").trim()}”`;
const leadOf = (s: string) => (/\bse pehle\b/i.test(s) ? "before " : /\btak\b/i.test(s) ? "by " : (s.match(/\b(before|by|until)\b/i)?.[1].toLowerCase().concat(" ") ?? ""));

function budget(quote: string, reason: string): Omit<OpenPoint, "itemId"> {
  const m = extractMoney(quote)[0] ?? extractMoney(`budget ${quote}`)[0];
  if (!m) return { value: quoted(quote), confirm: "an amount", edit: quote };
  const value = moneyText(m);
  const open = /\b(?:conflict\w*|contradict\w*|older|but)\b/i.test(reason) ? "which amount holds" : m.max === undefined ? "the ceiling" : "whether this is the ceiling";
  return { value, confirm: knowsCurrency(m) ? open : `currency and ${open}`, edit: value };
}

function deadline(quote: string, reason: string): Omit<OpenPoint, "itemId"> {
  const d = extractDates(quote)[0];
  if (reason.startsWith("The deadline is counted")) return { value: `counted from ${quoted(quote)}`, confirm: "exact date", edit: plainTitle(quote) };
  if (!d) {
    const word = detectVagueTerms(quote)[0]?.term ?? quote;
    return { value: quoted(word), confirm: "exact date", edit: word };
  }
  const lead = leadOf(quote);
  if (d.holiday) return { value: `${lead}${d.holiday}${d.iso ? ` (about ${shortDate(d.iso)})` : ""}`, confirm: "exact date", edit: `${lead}${d.holiday}` };
  if (d.iso && d.past) return { value: `${lead}${longDate(d.iso)}`, confirm: "a new date, this one has passed", edit: `${lead}${longDate(d.iso)}` };
  if (d.iso && d.day) return { value: `${lead}${dateText(d)}`, confirm: "whether this is a fixed date", edit: `${lead}${longDate(d.iso)}` };
  // "April end tak chahiye" → "April end"; a long sentence gives only its date.
  const said = plainTitle(quote);
  const words = said.split(" ").length <= 6 ? said : plainTitle(d.text);
  return { value: words, confirm: "exact date", edit: words };
}

/** What each kind of vague word leaves open. */
const VAGUE: Record<string, string> = {
  style: "examples of the look you mean",
  approx: "the exact number",
  quality: "how this will be checked",
  quantity: "how many",
  hedge: "whether it is in scope",
};

/** Only a bare "maybe" says nothing on its own: the point it stands next to is listed already. */
export const saysNothing = (i: ReviewItem) => Boolean(i.vague) && detectVagueTerms(i.quote ?? "")[0]?.groupId === "hedge";

export function openPoint(i: ReviewItem): OpenPoint {
  const quote = i.quote ?? i.text;
  const reason = i.reason ?? "";
  if (i.checklistField === "budget" || (i.category === "budget" && !i.checklistField)) return { itemId: i.id, ...budget(quote, reason) };
  if (i.checklistField === "deadline") return { itemId: i.id, ...deadline(quote, reason) };

  // The rules only saw a word that touches the topic.
  if (reason.startsWith("Mentioned, but")) return { itemId: i.id, value: `mentioned (${quoted(quote)})`, confirm: "the details", edit: "" };
  const isLook = ["brand_refs", "style_refs"].includes(i.checklistField ?? "") || /^(?:look and feel|style)\b/i.test(i.text);
  const group = detectVagueTerms(quote)[0]?.groupId;
  const said = i.vague ? quoted(quote) : plainTitle(i.text.replace(/^(?:maybe|perhaps|possibly|probably|ideally)\s+/i, "").replace(/[.]+$/, ""));
  const value = said.charAt(0).toUpperCase() + said.slice(1);
  const asked = reason.match(/\b(?:whether|which|who|how (?:many|much|long|often)|where)\b[^.;:]+/i)?.[0];
  const confirm =
    i.feature || i.category === "features" || /\bin scope\b/i.test(reason) ? VAGUE.hedge
    : isLook ? VAGUE.style
    : i.checklistField === "tone" ? "examples of the tone you mean"
    : /\bapproximate\b/i.test(reason) ? VAGUE.approx
    : /\bmeasurable\b/i.test(reason) ? VAGUE.quality
    : ((group && group !== "style" && VAGUE[group]) || asked || "the details");
  return { itemId: i.id, value, confirm, edit: i.vague ? quote : value };
}

export const openText = (o: Pick<OpenPoint, "value" | "confirm">) => `${o.value} · to confirm: ${o.confirm}`;
