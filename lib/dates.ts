import * as chrono from "chrono-node";
import { extractHolidays } from "./holidays";
import type { Span } from "./types";

export interface DateHit {
  /** The date expression exactly as written in the text. */
  text: string;
  span: Span;
  /** ISO date (yyyy-mm-dd). For anything but an exact date this is only a suggestion. Missing when unknown. */
  iso?: string;
  /** True when day, month and year are all stated (e.g. "1 March 2027"). */
  specific: boolean;
  /** True when the date is relative to today (e.g. "next week"), which drifts over time. */
  relative: boolean;
  /** Day and month are stated, with or without a year. */
  day?: boolean;
  /** Day and month are stated but not the year ("before March 15"). */
  noYear?: boolean;
  /** The date has already gone by: worth asking about, never a firm deadline. */
  past?: boolean;
  /** The deadline is counted from this date ("a week before that"), so this date is not the deadline. */
  anchor?: boolean;
  /** "ideally", "if possible": the word that makes a stated day a wish rather than a deadline. */
  hedge?: string;
  /** Festival name, for deadlines like "before Diwali". */
  holiday?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/**
 * "March 15", "March 15th, 2027": month first. chrono's UK parser reads "March 15" as March 2015,
 * so these are parsed here and win over chrono's result.
 */
const MONTH_FIRST =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?!\d|[:.]\d)(?:,?\s+(\d{4})\b)?/gi;

function monthFirst(text: string, reference: Date): DateHit[] {
  const out: DateHit[] = [];
  for (const m of text.matchAll(MONTH_FIRST)) {
    const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    const day = Number(m[2]);
    if (m[1] === "may") continue; // "we may 5 times change": the month is written May
    if (day < 1 || day > 31) continue;
    let year = m[3] ? Number(m[3]) : reference.getFullYear();
    const today = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
    if (!m[3] && new Date(year, month, day) < today) year++;
    const date = new Date(year, month, day);
    if (date.getMonth() !== month) continue; // 31 February
    out.push({
      text: m[0],
      span: { start: m.index, end: m.index + m[0].length },
      iso: isoOf(date),
      specific: Boolean(m[3]),
      relative: false,
      noYear: !m[3] || undefined,
      day: true,
    });
  }
  return out;
}

/** "7 days", "4 weeks": how long something takes, not a day. */
const DURATION = /^(?:(?:a|an|one|two|three|four|six|\d+)(?:\s?(?:-|–|to|or)\s?\d+)?|a few|few|a couple of)\s+(?:days?|weeks?|months?|years?)$/i;
/** "Returned within 30 days", "every 2 or 4 weeks", "2 years warranty": not about when the work is due. */
const NOT_THE_WORK_BEFORE = /\b(?:returns?|returned|exchanges?|exchanged|refunds?|refunded|warranty|guarantee|every|each|trial|subscri\w+|delivery takes|delivered)\b[^.!?\n]{0,24}$/i;
const NOT_THE_WORK_AFTER = /^\s*(?:returns?|exchanges?|refunds?|warranty|guarantee|(?:free )?trial|money[- ]back)\b/i;

/** Seasons and terms: a stretch of months, never a day. */
const SEASON = /\b(?:(?:in|by|before|for|sometime|early|late|end of|this|next|the|coming)\s+)+(?:spring|summer|autumn|winter|monsoon|semester|(?:school |winter |summer )?term|(?:financial |fiscal |academic )year|quarter)\b/gi;

/** "3 mahine mein", "do hafte ke andar", "agle mahine", "kal tak". */
const HINGLISH_TIME = /(?<![\w-])(?:(?:\d+|ek|do|teen|ch[ah]?ar|paanch|panch|chhe)(?:\s?(?:-|–|se)\s?(?:\d+|do|teen|char|chaar))?\s+(?:din|haft[ea]|mahin[ea])\s+(?:mein|me|main|ke andar|tak)|(?:agle|is|iss)\s+(?:haft[ea]|mahin[ea]|saal)(?:\s+(?:tak|mein|me))?|(?:kal|parso)\s+tak)(?![\w-])/gi;

const FUZZY = /\b(end|start|beginning|middle|mid|early|late|sometime|around|about|roughly|approximately|ideally|hopefully|maybe|probably)\b/i;

const WISH = "ideally|hopefully|preferably|maybe|perhaps|possibly|probably";
/** "ideally before March 15", "maybe live by 1 March": the wish word and the date share a clause. */
const WISH_BEFORE = new RegExp(String.raw`\b(${WISH})\b[^.!?;,\n]{0,40}$`, "i");
const WISH_AFTER = new RegExp(String.raw`^,?\s*(if possible|${WISH})\b`, "i");

/**
 * Extract date expressions. Dates are facts only when the text states them; we never invent one.
 * Exact dates are specific; "next Friday" is relative, "15 March" has no year, "before Diwali" is a festival.
 */
export function extractDates(text: string, reference: Date = new Date()): DateHit[] {
  const hits: DateHit[] = monthFirst(text, reference).map((h) => (FUZZY.test(text.slice(Math.max(0, h.span.start - 16), h.span.start)) ? { ...h, specific: false } : h));
  const free = (s: Span) => !hits.some((h) => h.span.start < s.end && s.start < h.span.end);

  for (const h of extractHolidays(text, reference)) {
    const span = { start: h.start, end: h.start + h.text.length };
    if (free(span)) hits.push({ text: h.text, span, iso: h.iso, specific: false, relative: false, holiday: h.name });
  }

  for (const m of text.matchAll(SEASON)) {
    const span = { start: m.index, end: m.index + m[0].length };
    if (free(span)) hits.push({ text: m[0], span, specific: false, relative: true });
  }

  for (const m of text.matchAll(HINGLISH_TIME)) {
    const span = { start: m.index, end: m.index + m[0].length };
    const near = text.slice(Math.max(0, span.start - 24), span.end + 24);
    if (free(span) && !/\b(?:returns?|exchange|refund|wapas|warranty|deliver\w*)\b/i.test(near)) hits.push({ text: m[0], span, specific: false, relative: true });
  }

  for (const r of chrono.en.GB.parse(text, reference, { forwardDate: true })) {
    if (r.text.trim().length <= 2) continue; // drop noise like "1" or "on"
    if (/^(?:a|an|per|each|every)\s+(?:day|week|month|year)s?$/i.test(r.text)) continue; // "3 lakh users a month"
    if (/\b(now|today|last|ago|previous|past)\b/i.test(r.text)) continue; // "for now", "last year": not deadlines
    if (!(r.start.isCertain("month") || r.start.isCertain("weekday") || /\b(week|month|year|tomorrow|today)\b/i.test(r.text))) continue;
    const span = { start: r.index, end: r.index + r.text.length };
    if (!free(span)) continue;
    if (/\b(?:days?|weeks?|months?|years?)$/i.test(r.text) && (NOT_THE_WORK_BEFORE.test(text.slice(Math.max(0, span.start - 60), span.start)) || NOT_THE_WORK_AFTER.test(text.slice(span.end)))) continue;
    // "end of January" or "early March" names a month, not a day: never a firm date.
    const fuzzy = FUZZY.test(text.slice(Math.max(0, r.index - 16), span.end));
    const dayAndMonth = r.start.isCertain("day") && r.start.isCertain("month");
    const relative = !r.start.isCertain("month") || DURATION.test(r.text) || /\b(next|this|tomorrow|today|in \d+|within|before|after|later)\b/i.test(r.text);
    const yearStated = r.start.isCertain("year");
    hits.push({
      text: r.text,
      span,
      // "a week before that" counts from another date, so no calendar date is suggested.
      iso: /\b(before|after|later)\b/i.test(r.text) ? undefined : isoOf(r.start.date()),
      specific: dayAndMonth && yearStated && !fuzzy && !relative,
      relative,
      noYear: (dayAndMonth && !yearStated && !relative) || undefined,
      day: (dayAndMonth && !relative) || undefined,
    });
  }
  // "We reopen on 3 May 2027 and must be live a week before that": 3 May is not the deadline.
  for (const h of hits) {
    if (!/^(?:a |an |one |two |three |\d+ )?(?:days?|weeks?|months?) (?:before|after)\b/i.test(h.text)) continue;
    const from = hits.filter((x) => x !== h && x.span.end <= h.span.start && h.span.start - x.span.end < 100).sort((a, b) => b.span.end - a.span.end)[0];
    if (from) from.anchor = true;
  }
  for (const h of hits) {
    const hedge = text.slice(Math.max(0, h.span.start - 60), h.span.start).match(WISH_BEFORE) ?? text.slice(h.span.end).match(WISH_AFTER);
    if (hedge) Object.assign(h, { hedge: hedge[1].toLowerCase(), specific: false });
  }
  const today = isoOf(reference);
  return hits
    .flatMap((h) => {
      if (!h.specific || !h.iso || h.iso >= today) return [h];
      // "We opened on 3 May 2010" is history; "live by 3 May 2026" is a deadline that has passed.
      return /\b(by|before|until|deadline|no later than)\b[^.\n]{0,16}$/i.test(text.slice(Math.max(0, h.span.start - 32), h.span.start)) ? [{ ...h, past: true }] : [];
    })
    .sort((a, b) => a.span.start - b.span.start);
}

/** Why a date is not firm, in one line. Undefined for an exact date. */
export function dateReason(d: DateHit): string | undefined {
  if (d.past) return "This date has already passed: confirm the new date";
  if (d.anchor) return "The deadline is counted from this date: confirm the exact launch date";
  if (d.specific && !d.relative) return undefined;
  if (d.holiday) return d.iso ? `A festival, not a date: ${d.holiday} is next around ${longDate(d.iso)}. Confirm the exact date` : "A festival, not a date: confirm the exact date";
  // Only when the day is known: "ideally by the end of January" names none.
  if (d.iso && d.day && d.hedge) return `“${d.hedge}” leaves this open: confirm whether ${dateText(d)} is a firm deadline`;
  if (d.iso && d.noYear) return `No year is given: confirm whether ${dateText(d)} is a firm deadline`;
  return "Relative or partial date: confirm the exact calendar date";
}

export const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export const YEAR_ASSUMED = "(year assumed)";
/** "15 March 2027 (year assumed)": a year the client did not give is never shown as theirs. */
export const dateText = (d: { iso?: string; noYear?: boolean }) => `${longDate(d.iso!)}${d.noYear ? ` ${YEAR_ASSUMED}` : ""}`;

/** Marks a year that stands in a point's wording but not in the client's words. */
export function markAssumedYear(text: string, quote: string | null | undefined): string {
  if (!quote || /\b20\d\d\b/.test(quote) || !extractDates(quote).some((d) => d.noYear)) return text;
  return text.replace(/\b(20\d\d)\b(?! \(year assumed\))/, `$1 ${YEAR_ASSUMED}`);
}

/** Grab the deadline phrasing around a date, e.g. "before 1 March 2027" or "by Friday". */
export function deadlinePhrase(text: string, hit: DateHit): { quote: string; span: Span } {
  const before = text.slice(Math.max(0, hit.span.start - 20), hit.span.start);
  const m = before.match(/\b(?:(?:before|by|until|no later than|on|for|in time for)\s+)(?:the\s+)?$/i);
  // Hinglish puts it after the date: "diwali se pehle", "15 march tak".
  const after = text.slice(hit.span.end).match(/^\s+(?:se pehle|tak)\b/i);
  if (!m && after) return { quote: text.slice(hit.span.start, hit.span.end + after[0].length), span: { start: hit.span.start, end: hit.span.end + after[0].length } };
  if (m) {
    const start = hit.span.start - m[0].length;
    return { quote: text.slice(start, hit.span.end), span: { start, end: hit.span.end } };
  }
  return { quote: hit.text, span: hit.span };
}
