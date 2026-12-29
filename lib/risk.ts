import { sentenceAround } from "./features";
import { hasHinglish } from "./hinglish";
import { extractHolidays } from "./holidays";
import { extractMoney, knowsCurrency } from "./money";
import { HIGH_FROM, LOW_BUDGET, MANY_FEATURES, MEDIUM_FROM, NOT_SIMPLE } from "./risk-config";
import { maskAiOrders } from "./rules";
import type { ProjectType, ReviewItem } from "./types";

/**
 * Scope risk: wording and gaps that often come before a project that grows. Rules only. It is advice
 * for the user, shown on screen and left out of everything the client gets, and it blocks nothing.
 */
export const SIGNS = ["small_job", "simple_many", "exposure", "unlimited", "clone", "anyone_can", "urgent", "rush_no_budget", "low_budget", "no_budget_no_deadline", "many_unclear"] as const;
export type SignKey = (typeof SIGNS)[number];
export type RiskLevel = "low" | "medium" | "high";

export interface Sign {
  key: SignKey;
  title: string;
  /** The client's own words, when the sign comes from a phrase. */
  quote?: string;
  /** Follows the title and the quote: "usually hides a long feature list". */
  reason: string;
}
export interface Risk {
  level: RiskLevel;
  signs: Sign[];
}

const PLACES =
  "amazon|flipkart|myntra|meesho|nykaa|etsy|ebay|alibaba|instagram|facebook|whatsapp|snapchat|tik ?tok|twitter|linkedin|pinterest|reddit|youtube|netflix|spotify|zomato|swiggy|blinkit|zepto|uber(?: eats)?|ola|rapido|doordash|deliveroo|airbnb|booking\\.com|makemytrip|oyo|urban company|tinder|bumble|upwork|fiverr|justdial|olx";
const KIN = "nephew|niece|friend|cousin|brother|sister|son|daughter|neighbou?r|uncle|bhai|dost|bhatija|bhanja";

/** One phrase each. `not`: what stands before the phrase and turns it into something else. */
const PHRASES: Array<{ key: SignKey; title: string; reason: string; re: RegExp; not?: RegExp }> = [
  {
    key: "small_job",
    title: "Size guess",
    reason: "often means the client expects a small price too.",
    re: /\bquick (?!questions?\b|reply\b|response\b|call\b|chat\b|note\b|look\b|check\b|links?\b|access\b|search\b|view\b|delivery\b|order\b|buy\b)\w+|\b(?:small|tiny|easy|little|chh?ota(?: sa)?) (?:job|task|project|thing|work|kaam)\b|\bshould be (?:very |pretty |quite |really )?(?:easy|quick|straightforward)\b(?! to\b)|\b(?:won['’]t|shouldn['’]t) take (?:you )?(?:long|much time)\b/i,
  },
  { key: "exposure", title: "Pay in exposure", reason: "is not a payment. Settle the price first.", re: /\b(?:for|great|good|free|get|more|lots? of) (?:the )?(?:exposure|publicity)\b|\b(?:good|great|nice) for your portfolio\b/i },
  { key: "unlimited", title: "No limit on changes", reason: "has no end. Agree a number of rounds.", re: /\b(?:unlimited|endless) (?:free )?(?:changes|revisions?|edits|corrections|rounds)\b|\bas many (?:changes|revisions|edits) as\b/i },
  {
    key: "clone",
    title: "Clone request",
    reason: "usually hides a long feature list.",
    re: new RegExp(String.raw`\b(?:just |exactly |same )?(?:like|similar to|clone of|copy of) (?:an? |the )?(?:${PLACES})\b|\b(?:${PLACES}) (?:jaisa|jaise|jaisi|type|clone|ki tarah|ke jaisa)\b`, "i"),
    not: /\b(?:look\w*|styles?|feel|designs?|colou?rs?|branding|vibe|sites|apps|platforms|marketplaces|media|tools|links)(?: \w+)?\s*$/i,
  },
  {
    key: "anyone_can",
    title: "Compared with a favour",
    reason: "sets the price against free work.",
    re: new RegExp(String.raw`\bmy (?:${KIN}) (?:can|could|would|will|offered to) (?:also |easily |just )?(?:do|make|build|design|finish|code)\b[^.!?\n]{0,30}|\b(?:${KIN}) (?:\w+ )?(?:kar|bana) (?:dega|degi|sakta|sakti)\b`, "i"),
  },
  { key: "urgent", title: "Rush", reason: "leaves no room for changes. Agree a date, and a price for speed.", re: /\b(?:urgent(?:ly)?|asap|as soon as possible|immediately|right away|jaldi|turant)\b/i, not: /\b(?:not|no|isn['’]t|nothing)(?: \w+){0,2}\s*$/i },
];

function phrase(text: string, p: (typeof PHRASES)[number]): string | undefined {
  for (const m of text.matchAll(new RegExp(p.re.source, "gi"))) {
    const before = text.slice(sentenceAround(text, m.index).start, m.index);
    if (!p.not?.test(before)) return m[0].trim();
  }
}

const isFeature = (i: ReviewItem) => i.label !== "missing" && i.category === "features" && !i.vague && !i.owned && i.checklistField !== "shipping";
const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? "" : "s"}`;

/** The budget in one of the currencies of the table, or nothing to compare. */
function budgetIn(item: ReviewItem, text: string): { currency: "INR" | "GBP" | "USD"; max: number } | undefined {
  const said = item.quote ?? item.text;
  const m = extractMoney(said)[0] ?? extractMoney(`budget ${said}`)[0];
  if (m?.max === undefined) return undefined;
  // "20k tak" in a Hinglish message is rupees. In plain English nobody can tell.
  const currency = m.currency ?? (knowsCurrency(m) || hasHinglish(text) ? "INR" : null);
  return currency === "INR" || currency === "GBP" || currency === "USD" ? { currency, max: m.max } : undefined;
}

/** Only the festival's name is used, not its next date, so any day will do. */
const ANY_DAY = new Date(0);

/** `text`: everything the client wrote before the agreement. `items`: the points as they are now. */
export function scopeRisk(given: string, items: ReviewItem[], type: ProjectType): Risk {
  const text = maskAiOrders(given);
  const signs: Sign[] = [];
  for (const p of PHRASES) {
    const quote = phrase(text, p);
    if (quote) signs.push({ key: p.key, title: p.title, quote, reason: p.reason });
  }

  const features = items.filter(isFeature).length;
  const simple = text.match(/\b(?:simple|basic) \w+/i)?.[0];
  if (simple && features >= NOT_SIMPLE) signs.push({ key: "simple_many", title: "Not so simple", quote: simple, reason: `comes with ${features} features.` });

  const about = (field: string) => items.filter((i) => i.checklistField === field && i.label !== "missing");
  const budgets = about("budget");
  const deadlines = about("deadline");
  const festival = deadlines.flatMap((d) => (d.quote ? extractHolidays(d.quote, ANY_DAY) : []))[0]?.text;
  const rush = signs.find((s) => s.key === "urgent")?.quote;
  if (budgets.length === 0 && (rush || festival)) signs.push({ key: "rush_no_budget", title: "Deadline without a budget", quote: festival ?? rush, reason: "sets a time but no money." });
  if (budgets.length === 0 && deadlines.length === 0 && !rush) signs.push({ key: "no_budget_no_deadline", title: "No budget and no deadline", reason: "nothing to plan or price against yet." });

  if (features >= MANY_FEATURES) {
    const low = budgets.find((b) => {
      const m = budgetIn(b, text);
      return m && m.max < LOW_BUDGET[type][m.currency];
    });
    if (low) signs.push({ key: "low_budget", title: "Low budget", quote: low.quote, reason: `has to cover ${features} features.` });
  }

  const count = (label: ReviewItem["label"]) => items.filter((i) => i.label === label).length;
  const [unclear, confirmed] = [count("unclear"), count("confirmed")];
  if (unclear > confirmed) signs.push({ key: "many_unclear", title: "More unclear than confirmed", reason: `${plural(unclear, "point")} unclear, ${confirmed} confirmed.` });

  const level = signs.length >= HIGH_FROM ? "high" : signs.length >= MEDIUM_FROM ? "medium" : "low";
  return { level, signs: signs.sort((a, b) => SIGNS.indexOf(a.key) - SIGNS.indexOf(b.key)) };
}
