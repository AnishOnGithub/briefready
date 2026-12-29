import { hasHinglish } from "./hinglish";
import { extractMoney, isFirmAmount, moneyText, type Currency, type MoneyHit } from "./money";
import type { ReviewItem } from "./types";

/**
 * "Budget 50-60k" could be rupees, pounds or dollars, and the difference is a hundredfold. So a
 * budget without a currency is never Confirmed, by the rules or by the AI. Rupees are suggested where
 * the words point to them, and still asked about.
 */
export const NO_CURRENCY = "Currency not stated";
const LIKELY_RUPEES = " (probably ₹)";

const SYMBOL: Record<Currency, string> = { INR: "₹", USD: "$", GBP: "£", EUR: "€", AUD: "A$", CAD: "C$" };
const NAMED: Array<[RegExp, Currency]> = [
  [/₹|\b(?:inr|rupees?|rupaye?|rupaiy?e|rs)\b/i, "INR"],
  [/£|\bgbp\b|\b(?:in|pounds) (?:pounds|sterling)\b/i, "GBP"],
  [/€|\b(?:eur|euros?)\b/i, "EUR"],
  [/\b(?:a\$|aud)|\baustralian dollars?\b/i, "AUD"],
  [/\b(?:c\$|cad)|\bcanadian dollars?\b/i, "CAD"],
  [/(?<![a-z])(?:us)?\$|\busd\b|\bus dollars?\b|\bin dollars\b/i, "USD"],
];

export const moneyIn = (s: string): MoneyHit | undefined => extractMoney(s)[0] ?? extractMoney(`budget ${s}`)[0];

/** The one currency the whole text speaks in, or null when it names none or several. */
export function currencyNamed(text: string): Currency | null {
  const named = new Set(NAMED.filter(([re]) => re.test(text)).map(([, c]) => c));
  for (const m of extractMoney(text)) if (m.currency) named.add(m.currency);
  return named.size === 1 ? [...named][0] : null;
}

/** Lakh, crore or "k" among Hindi words. In plain English "3 lakh" could also be taka or Pakistani rupees. */
const looksLikeRupees = (m: MoneyHit, text: string) => /\b(?:lakhs?|laa?kh|lacs?|crores?|karod|cr|ha[zj]aa?r)\b|\d\s?(?:lakhs?|lacs?|crores?|cr|L|k)\b/i.test(m.raw) && (hasHinglish(text) || /\p{Script=Devanagari}/u.test(text));

const grouped = (n: number, c: Currency) => n.toLocaleString(c === "INR" ? "en-IN" : "en-GB");
const PERIOD = /\s?(?:(?:per|a|\/|each|every)\s?(?:month|week|year|post|article|page|hour|day)|monthly)\s*$/i;

/**
 * An amount as a person would write it down: "50-60k tak" → "₹50,000–60,000", "3 lakh tak" → "up to ₹3 lakh".
 * Without a currency it stays "50–60k".
 */
export function moneyLabel(m: MoneyHit, currency: Currency | null = m.currency, lead = true): string {
  const own = moneyText(m);
  const word = own.match(/^(?:around|up to|at least) /)?.[0] ?? "";
  if (!currency) return lead ? own : own.slice(word.length);
  const lakh = m.raw.match(/lakhs?|laa?kh|lacs?|crores?|karod|\bcr\b|\dL\b/i)?.[0];
  const [size, name] = !lakh ? [1, ""] : /^[ck]/i.test(lakh) ? [1e7, " crore"] : [1e5, " lakh"];
  const figures = [m.min, m.max].filter((n, i, all): n is number => n !== undefined && all.indexOf(n) === i).map((n) => grouped(n / size, currency));
  return `${lead ? word : ""}${SYMBOL[currency]}${figures.join("–")}${name}${m.raw.match(PERIOD)?.[0].replace(/^(?=\S)/, " ").toLowerCase() ?? ""}`;
}

const isBudget = (i: ReviewItem) => i.checklistField === "budget" || (i.category === "budget" && !i.checklistField);

const ASKS_PRICE = /\bhow much\b|\bwhat\b[^.?!]*\b(?:cost|charge|price|rates?)\b|\b(?:cost|charge) (?:me|us)\b|\b(?:best|your) (?:price|rates?|quote|quotation)\b|\b(?:share|send|give)\b[^.?!]*\b(?:quote|quotation|estimate|price)\b|\bkitn[aei]\b|\bkharch[ae]?\b|कितन/i;

const SOME_AMOUNT = /\d|\b(?:hundred|thousand|million|lakhs?|lacs?|crores?|hazaa?r|sau|grand)\b/i;

/**
 * "How much would this cost?" asks for our price and gives no budget, so an AI point that calls it one is
 * left out and the budget stays Missing. A budget described without any amount is never Confirmed.
 */
export function withRealBudgets(items: ReviewItem[]): ReviewItem[] {
  return items.flatMap((i) => {
    if (i.label === "missing" || !isBudget(i) || !i.quote || moneyIn(i.quote) || SOME_AMOUNT.test(i.quote)) return [i];
    if (ASKS_PRICE.test(i.quote) && !/\bbudget\b/i.test(i.quote)) return [];
    return [i.label === "confirmed" && i.checklistField === "budget" ? { ...i, label: "unclear" as const, reason: "No amount is given" } : i];
  });
}

/** `text`: everything written in the exchange, so that "₹" or "in rupees" anywhere settles it. */
export function withCurrencyCheck(items: ReviewItem[], text: string): ReviewItem[] {
  if (currencyNamed(text)) return items;
  return items.map((i) => {
    if (i.label === "missing" || i.source === "user" || !isBudget(i) || !i.quote) return i;
    const m = moneyIn(i.quote);
    if (!m || m.currency) return i;
    const why = `${NO_CURRENCY}${looksLikeRupees(m, text) ? LIKELY_RUPEES : ""}`;
    if (i.label === "unclear" && i.reason?.endsWith(why)) return i;
    // The AI often says so in words of its own. One wording, ours: the question and the brief are built on it.
    const other = i.label === "confirmed" ? "" : (i.reason ?? "").split(/(?<=[.;])\s+/).filter((s) => !/\b(?:currency|rupees?|inr|dollars?|pounds)\b|₹/i.test(s)).join(" ").replace(/[.;\s]+$/, "");
    return { ...i, label: "unclear", reason: other ? `${other.slice(0, 240)}. ${why}` : why };
  });
}

/** What the reason says is open about the currency: nothing, or whether it is rupees. */
export const currencyOpen = (reason = ""): { open: boolean; only: boolean; guess: Currency | null } => ({
  open: reason.includes(NO_CURRENCY),
  only: reason.startsWith(NO_CURRENCY),
  guess: reason.includes(LIKELY_RUPEES) ? "INR" : null,
});

/** The question about a budget whose currency is open, or null when it isn't. With `advance`, it also asks about paying part of it early. */
export function currencyQuestion(item: ReviewItem, more: "" | "advance" | "clause" = ""): string | null {
  const { open, only, guess } = currencyOpen(item.reason);
  const m = open && item.quote ? moneyIn(item.quote) : undefined;
  if (!m) return null;
  const firm = only && isFirmAmount(m);
  const amount = moneyLabel(m, guess, false);
  if (more === "clause") return guess ? `is the budget ${amount} or in another currency` : `which currency is the budget of ${amount} in`;
  if (more === "advance") {
    if (guess) return `Is your budget${firm ? "" : " ceiling"} ${amount} or in another currency, and can you pay part of it in advance?`;
    return `Which currency is your budget of ${amount} in, and can you pay part of it in advance?`;
  }
  if (guess) return firm ? `For the budget, is that ${amount}, or another currency?` : `Is your budget ceiling ${amount}, or is that in another currency?`;
  return firm ? `Which currency is your budget of ${amount} in?` : `Which currency is your budget of ${amount} in, and is that the ceiling?`;
}
