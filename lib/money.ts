import type { Span } from "./types";

/**
 * Money parser: Indian and international amounts, units, ranges, bounds and hedges.
 *
 * "₹2 lakh", "Rs. 40,000", "2–3 lakh", "between 40k and 60k", "under 1L", "around £15,000".
 * Amounts with no currency and only a light unit (50k, 1L, 40000) count when the words around
 * them are about money, so "1,200 words" and "5k run" are not budgets.
 */
export type Currency = "INR" | "USD" | "GBP" | "EUR" | "AUD" | "CAD";

export interface MoneyHit {
  /** null when the text gives no currency ("budget 50k", "3 lakh"). */
  currency: Currency | null;
  /** Lowest and highest amount stated. A single figure sets both; "under 1L" sets max only. */
  min?: number;
  max?: number;
  /** Hedged ("around", "roughly", "-ish", "flexible"): not a figure to rely on. */
  approx: boolean;
  /** Exactly as written, including the bound or hedge word. */
  raw: string;
  span: Span;
}

const DIGITS = String.raw`(?:\d{1,3}(?:\.\d{3})+(?![\d.])|\d[\d,]*(?:\.\d+)?)`;
const PRE = String.raw`(?:₹|rs\.?|inr|us\$|usd|a\$|aud|c\$|cad|\$|£|gbp|€|eur)`;
const UNIT = String.raw`(?:lakhs?|laa?kh|lacs?|crores?|karod|cr|thousand|hazaa?r|hajaa?r|million|mn|k|l|m)`;
/** "do lakh", "pachas hazaar", "twenty-five thousand": a number in words counts only in front of such a unit. */
const ENGLISH: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15 };
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const HINDI: Record<string, number> = {
  ek: 1, dedh: 1.5, do: 2, dhai: 2.5, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10, pandrah: 15, bees: 20,
  pachees: 25, pachis: 25, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
};
const any = (o: Record<string, number>) => Object.keys(o).join("|");
const EN = String.raw`(?:(?:${any(TENS)})(?:[ -](?:${any(ENGLISH)}))?|${any(ENGLISH)})`;
const HI = String.raw`(?:${any(HINDI)})`;
const BIG = String.raw`(?:lakhs?|laa?kh|lacs?|crores?|karod|thousand|hazaa?r|hajaa?r|million)`;
/** Never the end of a longer number: "two hundred thousand" is not read as a hundred thousand. */
const IN_WORDS = String.raw`(?<!\b(?:hundred|${any(ENGLISH)}|${any(TENS)})(?: and)?[ -])\b${EN}(?=(?:\s?(?:-|–|to|or)\s?${EN})?\s${BIG}\b)|(?<!\bsau )\b${HI}(?=(?:\s?(?:-|–|se|ya|\s)\s?${HI})?\s${BIG}\b)`;
const NUM = String.raw`(?:${DIGITS}|${IN_WORDS})`;
const POST = String.raw`(?:rupees|rupaye|rupaiy?e|rupaya|rupay|रुपये|रुपए|रुपया|rs\.?|inr|pounds|dollars|euros?|usd|gbp|eur|aud|cad)`;
/** One amount: optional currency, number, optional unit, optional trailing currency or "/-". */
const amount = (n: string) =>
  String.raw`(?<pre${n}>${PRE})?\s?(?<num${n}>${NUM})(?:\s?-?(?<unit${n}>${UNIT})(?![a-z]))?(?:\s?(?<post${n}>${POST})(?![a-z]))?(?:\s?/-)?`;
const AMOUNT = new RegExp(String.raw`(?<![\w.,/-])${amount("A")}(?:(?:\s?(?:-|–|—|to|and|or|se|ya)\s?|(?<=\b${HI})\s(?=${HI}\s))${amount("B")})?`, "gi");

const CURRENCY: Array<[RegExp, Currency]> = [
  [/^(₹|rs\.?|inr|rup\w+|रुप.*)$/i, "INR"],
  [/^(a\$|aud)$/i, "AUD"],
  [/^(c\$|cad)$/i, "CAD"],
  [/^(us\$|\$|usd|dollars)$/i, "USD"],
  [/^(£|gbp|pounds)$/i, "GBP"],
  [/^(€|eur|euros?)$/i, "EUR"],
];
const currencyOf = (...marks: Array<string | undefined>): Currency | null => {
  for (const m of marks) {
    const hit = m && CURRENCY.find(([re]) => re.test(m));
    if (hit) return hit[1];
  }
  return null;
};

function unitValue(unit: string | undefined): number {
  const u = unit?.toLowerCase();
  if (!u) return 1;
  if (u === "k" || u === "thousand" || /^ha[zj]/.test(u)) return 1e3;
  if (u === "l" || u.startsWith("la")) return 1e5;
  if (u.startsWith("cr") || u === "karod") return 1e7;
  return 1e6;
}
/** Units that only ever count money in client messages. */
const strongUnit = (u: string | undefined) => /^(lakhs?|laa?kh|lacs?|crores?|karod|cr|ha[zj]aa?r)$/i.test(u ?? "");
/** "5 m" and "2 l" are usually metres and litres, so the short units must be written like money: 5M, 1L. */
const unitWrittenRight = (u: string | undefined) => !u || !/^[lm]$/.test(u) || u === "m";

const MAX_WORDS = "under|below|up ?to|upto|max(?:imum|\\.)?(?: of)?|(?:not|no) more than|less than|within|at most|cap(?:ped)? (?:at|of)";
const MIN_WORDS = "at least|min(?:imum)?(?: of)?|over|above|more than|upwards of|starting (?:at|from)";
const HEDGE_WORDS =
  "around|approx(?:\\.|imately)?|roughly|about|circa|~|maybe|perhaps|probably|possibly|somewhere (?:around|between|near)|in the region of|give or take|say|ballpark(?: of)?|hopefully|ideally";
const BEFORE = new RegExp(String.raw`(?:^|[\s(,:])((?:(?:${HEDGE_WORDS}|${MAX_WORDS}|${MIN_WORDS}|between|from)\s*)+)$`, "i");
const AFTER_HEDGE = /^\s?(?:-?ish\b|or so\b|approx(?:\.|imately)?|roughly|give or take|\(?(?:flexible|negotiable|tbd|to be decided|not fixed|not final)\)?|ke (?:around|aas ?paas|kareeb)\b|(?:,| but| and)? ?(?:it(?:'s| is) )?(?:flexible|negotiable|tbd)\b)/i;
const AFTER_BOUND = /^\s?(max(?:imum)?|tops|tak|ke andar|se (?:zyada|jyada|zada|jada|upar) nahi+n?|se (?:kam|neeche)(?! nahi)|min(?:imum)?)\b/i; // "50k tak": up to 50k

const MONEY_CONTEXT = /\b(budget\w*|spend\w*|afford|pay you|quote|cost\w*|price\w*|invest\w*|set aside|funds?|fees?|dunga|dungi|denge|doonga|de sakt[aei]|kharch[ae]?|paisa|paise)\b/i;
/** Things people count that are not money: "3 lakh users", "1,200 words", "10k run". */
const COUNTED =
  /^\s*(?:\+\s*)?(?:(?!(?:a|per|each|every)\s)[a-z]+\s)?(users?|customers?|people|members?|followers?|subscribers?|downloads?|visitors?|views?|words?|pages?|products?|items?|sku'?s|photos?|images?|posts?|articles?|orders?|students?|guests?|seats?|covers|employees|staff|run\b|race|km|miles?|metres?|meters?|litres?|liters?|bottles?|kg|px|dpi|mb|gb|din|haft[ea]|mahin[ea]|saal|days?|weeks?|months?|years?|hours?|minutes?|options?|rounds?|concepts?|screens?|locations?|branches|am\b|pm\b|st\b|nd\b|rd\b|th\b|log|bachch?e|%)(?![a-z])/i;
/** Amounts that describe the client's business, not what they will pay for the project. */
const NOT_BUDGET = /\b(paid|charged|sell(?:s|ing)?|sold|revenue|turnover|sales of|raised|tickets?|vouchers?|products? (?:from|at|cost)|priced (?:at|from)|donations?|salary|earn\w*)\b[^.!?\n]{0,40}$/i;

const PERIOD = /^\s?(?:per|a|\/|each|every)\s?(?:month|week|year|post|article|page|hour|day)\b|^\s?monthly\b/i;
/** Delivery charges and free-delivery limits: "UK only, £3.95 flat rate", "free over $50", "999 ke upar free". */
const DELIVERY_BEFORE = /\b(?:shipping|delivery|postage|courier|free)\b[^.!?\n]{0,40}$/i;
const DELIVERY_AFTER = /^\s*(?:flat(?: rate)?|(?:for )?(?:shipping|delivery|postage)|ke upar)\b/i;

/** "website for cafe, 50k, asap": an amount that is a whole entry of its own. */
const standsAlone = (before: string, after: string) => /(?:^|[,;\n(])\s*$/.test(before) && /^\s*(?:[,;.)\n]|$)/.test(after);

/** "1,200", "2,00,000" and, as written in much of Europe, "1.200". */
const wordValue = (s: string): number | undefined => {
  const parts = s.toLowerCase().split(/[ -]/);
  const values = parts.map((w) => ENGLISH[w] ?? TENS[w] ?? HINDI[w]);
  return values.includes(undefined as never) ? undefined : values.reduce((a, b) => a + b, 0);
};
const toNumber = (s: string) => wordValue(s) ?? Number(/^\d{1,3}(?:\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s.replace(/,/g, ""));

export function extractMoney(text: string): MoneyHit[] {
  const out: MoneyHit[] = [];
  for (const m of text.matchAll(AMOUNT)) {
    const g = m.groups!;
    let end = m.index + m[0].length;
    let hasB = g.numB !== undefined;
    // "£3,000 and 5 pages": the second number is not part of the amount.
    const secondIsCount = hasB && !g.preB && !g.unitB && !g.postB && COUNTED.test(text.slice(end, end + 30));
    if (secondIsCount) {
      hasB = false;
      end = m.index + m[0].slice(0, m[0].search(/\s?(?:-|–|—|\bto\b|\band\b|\bor\b)\s?\d/i)).length;
    }
    const lead = m[0].length - m[0].trimStart().length;
    let start = m.index + lead;

    const unitB = hasB ? g.unitB : undefined;
    const units = [g.unitA, unitB];
    if (!units.every(unitWrittenRight)) continue;
    const currency = currencyOf(g.preA, g.postA, hasB ? g.preB : undefined, hasB ? g.postB : undefined);

    const after = text.slice(end, end + 40);
    const before = text.slice(Math.max(0, start - 48), start);
    const sentence = text.slice(Math.max(text.lastIndexOf("\n", start - 1), text.lastIndexOf(". ", start - 1)) + 1, end + (after.search(/[.!?\n]/) + 1 || after.length));
    const word = before.match(BEFORE)?.[1] ?? "";
    const context = MONEY_CONTEXT.test(sentence);

    if (!currency) {
      if (COUNTED.test(after)) continue;
      const unit = units.find(Boolean);
      const plain = !unit;
      if (plain) {
        // A bare number needs "budget" (or similar) in the sentence and must look like an amount.
        const digits = g.numA.replace(/\D/g, "").length;
        if (!context || digits < 3 || /^(19|20)\d\d$/.test(g.numA)) continue;
      } else if (!strongUnit(unit) && !context && !word && !AFTER_BOUND.test(after) && !PERIOD.test(after) && !standsAlone(before, after)) continue;
      if (/^m$/.test(unit ?? "") && !context) continue;
    }
    if ((NOT_BUDGET.test(before) || DELIVERY_BEFORE.test(before) || DELIVERY_AFTER.test(after)) && !/\bbudget\b/i.test(before)) continue;

    let a = toNumber(g.numA);
    const b = hasB ? toNumber(g.numB) : a;
    // "2–3 lakh" and "£5-8k": the first number takes the second one's unit.
    a *= g.unitA ? unitValue(g.unitA) : hasB && unitB && a <= b ? unitValue(unitB) : 1;
    const top = hasB ? b * unitValue(unitB ?? (g.unitA && b < a ? g.unitA : undefined)) : a;

    if (word) start -= before.length - before.lastIndexOf(word);
    const hedgeAfter = after.match(AFTER_HEDGE);
    const boundAfter = after.match(AFTER_BOUND);
    if (hedgeAfter) end += hedgeAfter[0].length;
    else if (boundAfter) end += boundAfter[0].length;

    const approx = new RegExp(String.raw`(?:^|\s)(?:${HEDGE_WORDS})(?:\s|$)`, "i").test(word) || Boolean(hedgeAfter);
    const isMax = !hasB && (new RegExp(MAX_WORDS, "i").test(word) || /^\s?(max|tops|tak|ke andar|se )/i.test(boundAfter?.[0] ?? ""));
    const isMin = !hasB && !isMax && (new RegExp(`${MIN_WORDS}|\\bfrom\\b`, "i").test(word) || /^\s?min/i.test(boundAfter?.[0] ?? ""));

    // "per article 800 rs", "har mahine 15k": what the amount is for comes first.
    const each = !word && text.slice(0, start).match(/\b(?:per|har|each|every)\s(?:article|post|page|reel|word|month|mahin[ea]|week|haft[ea])\s*(?:(?:ka|ke|ki)\s+)?$/i);
    if (each) start -= each[0].length;
    const period = text.slice(end).match(PERIOD);
    if (period) end += period[0].length;

    const raw = text.slice(start, end).replace(/[\s,]+$/, "");
    out.push({
      currency,
      ...(isMax ? {} : { min: Math.min(a, top) }),
      ...(isMin ? {} : { max: Math.max(a, top) }),
      approx,
      raw,
      span: { start, end: start + raw.length },
    });
  }
  return out;
}

/** A ceiling, a figure or a range can be priced against; an approximate or minimum-only one cannot. */
export const isFirmAmount = (h: MoneyHit) => !h.approx && h.max !== undefined;

/**
 * An amount as it reads in an English brief: "50-60k tak" → "50–60k", "40-50k ke around" → "around 40–50k",
 * "3 lakh tak" → "up to 3 lakh". The figures themselves are never changed.
 */
export function moneyText(h: MoneyHit): string {
  const figures = h.raw.match(new RegExp(String.raw`${PRE}?\s?${NUM}.*$`, "i"))?.[0] ?? h.raw;
  const amountOnly = figures
    .replace(/\s*(?:\bke (?:around|aas ?paas|kareeb)|\btak|\bke andar|\bse (?:(?:zyada|jyada|zada|jada|upar) nahi+n?|kam|neeche)|\bmax(?:imum)?|\btops|\bmin(?:imum)?|-?\s?\bish|\bor so|\bapprox(?:\.|imately)?|\broughly|\bgive or take|[,(]?\s*(?:but |and )?(?:it(?:'s| is) )?(?:flexible|negotiable|tbd|to be decided|not fixed|not final)\)?)\s*$/i, "")
    .replace(/\s?(?:-|–|—|\bto\b|\band\b|\bse\b|\bya\b)\s?(?=[₹£$€]?\s?\d)/i, "–")
    .replace(new RegExp(String.raw`^(${HI})\s(?=${HI}\s)`, "i"), "$1–")
    .replace(new RegExp(String.raw`\b(?:${EN}|${HI})\b(?=.*\s\p{L})`, "giu"), (w) => String(wordValue(w) ?? w))
    .replace(/\bha[zj]aa?r\b/i, "thousand")
    .replace(/\brup(?:aye|aiy?e|aya|ay)\b/i, "rupees")
    .trim();
  const range = h.min !== undefined && h.max !== undefined && h.min !== h.max;
  const lead = h.approx ? "around " : range ? "" : h.min === undefined ? "up to " : h.max === undefined ? "at least " : "";
  return `${lead}${amountOnly}`;
}
/** The currency is stated or implied: lakh and crore are only used for rupees. */
export const knowsCurrency = (h: MoneyHit) => h.currency !== null || /\b(?:lakhs?|lacs?|crores?|cr)\b|\dL\b/i.test(h.raw);
