import * as chrono from "chrono-node";
import type { Span } from "./types";

export interface DateHit {
  /** The date expression exactly as written in the text. */
  text: string;
  span: Span;
  /** ISO date (yyyy-mm-dd) of the parsed date. */
  iso: string;
  /** True when day, month and year are all stated or unambiguous (e.g. "1 March 2027"). */
  specific: boolean;
  /** True when the date is relative to today (e.g. "next week"), which drifts over time. */
  relative: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Extract date expressions with chrono-node. Dates are facts only when the text states them;
 * we never invent one. "next Friday" is extracted but flagged as relative.
 */
export function extractDates(text: string, reference: Date = new Date()): DateHit[] {
  const results = chrono.en.GB.parse(text, reference, { forwardDate: true });
  return results
    .filter((r) => r.text.trim().length > 2) // drop noise like "1" or "on"
    .filter((r) => r.start.isCertain("month") || r.start.isCertain("weekday") || /\b(week|month|year|tomorrow|today)\b/i.test(r.text))
    .map((r) => {
      const d = r.start.date();
      // "end of January" or "early March" names a month, not a day: never a firm date.
      const fuzzy = /\b(end|start|beginning|middle|mid|early|late|sometime)\b/i.test(text.slice(Math.max(0, r.index - 16), r.index + r.text.length));
      const specific = r.start.isCertain("day") && r.start.isCertain("month") && !fuzzy;
      const relative = !r.start.isCertain("month") || /\b(next|this|tomorrow|today|in \d+|within)\b/i.test(r.text);
      return {
        text: r.text,
        span: { start: r.index, end: r.index + r.text.length },
        iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
        specific,
        relative,
      };
    });
}

/** Grab the deadline phrasing around a date, e.g. "before 1 March 2027" or "by Friday". */
export function deadlinePhrase(text: string, hit: DateHit): { quote: string; span: Span } {
  const before = text.slice(Math.max(0, hit.span.start - 12), hit.span.start);
  const m = before.match(/\b(before|by|until|no later than|on|for)\s+$/i);
  if (m) {
    const start = hit.span.start - m[0].length;
    return { quote: text.slice(start, hit.span.end), span: { start, end: hit.span.end } };
  }
  return { quote: hit.text, span: hit.span };
}
