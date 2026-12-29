import { CATEGORY_ORDER, CATEGORY_PRIORITY } from "./categories";
import { isSingleAnswer } from "./carry-over";
import { findField } from "./checklists";
import { asksForOwned } from "./client-owned";
import { currencyQuestion } from "./currency";
import { extractDates, longDate } from "./dates";
import { withoutKnownExamples, withPageExamples } from "./examples";
import { hasLooseHinglish } from "./hinglish";
import { extractMoney } from "./money";
import { asksAbout, asksForFeatures, asksForSettled, settledTopics, SHORT_FEATURE_LIST, whatElseQuestion, logoSettled, withoutLogo } from "./settled";
import { detectVagueTerms } from "./vague-terms";
import type { ClientQuestion, Priority, ProjectType, ReviewItem } from "./types";

/**
 * Improvement 3: prioritised, ready-to-send client questions.
 * P1 Needed to quote · P2 Needed to start · P3 Nice to know. At most 8, P1 first,
 * each at most 20 words, each linked to the point(s) it resolves.
 *
 * Every topic has one hand-written question. Two topics share a question only when a hand-written
 * pair exists for them; field names are never joined into a list.
 *
 * Nothing the client already gave is asked again. When some features are Confirmed, the question
 * about features names them and asks what else is needed.
 */
export const MAX_QUESTIONS = 8;
export const MAX_WORDS = 20;

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** What is wrong with a question, or an empty list. Used by the builder, the tests and the eval. */
export function questionProblems(q: string): string[] {
  const problems: string[] = [];
  if (!q.trim().endsWith("?")) problems.push("does not end with a question mark");
  if (wordCount(q) > MAX_WORDS) problems.push(`longer than ${MAX_WORDS} words`);
  const words = q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  for (let i = 0; i + 2 < words.length; i++) {
    const t = words.slice(i, i + 3).join(" ");
    if (seen.has(t)) problems.push(`repeats "${t}"`);
    seen.add(t);
  }
  if (/\b(your who|tell us about your)\b/i.test(q)) problems.push("joins field labels");
  return problems;
}

export function priorityOf(item: ReviewItem, type: ProjectType): Priority {
  if (item.own) return item.own.blocks ? 1 : 2;
  const field = findField(type, item.checklistField);
  if (field) return field.priority;
  // A vague word found by rule ("maybe", "nice to have") is worth asking about, but on its own
  // it does not block pricing: at most P2.
  if (item.vague) return Math.max(2, CATEGORY_PRIORITY[item.category]) as Priority;
  return CATEGORY_PRIORITY[item.category];
}

/** The advance is paid by the client, not asked for by them. */
const asksClientToCharge = (q: string) => /\bdo you (?:require|need|charge|ask for|take)\b[^?]*\b(?:advance|deposit|up ?front)\b/i.test(q);
/** The app never names a price, and a placeholder is nobody's question. */
const offersPrice = (q: string) => /\b(?:our|my) (?:estimate|price|quote|rate|fee)s?\b|\bwe(?:['’]d| would)? (?:charge|estimate)\b|\b(?:around|about|for|of) X\b|\[[^\]]*\]|\bX{2,}\b/i.test(q.replace(/\bx\b/g, ""));

export const isOpen = (i: ReviewItem) => i.label === "missing" || i.label === "unclear";

/**
 * Topics that may share one question, with the hand-written question for both. Tried in this
 * order when there are more open topics than questions, least important first.
 *
 * Only topics a client would think about together. Two that have nothing to do with each other stay
 * two questions, also when that means the least important one is left out.
 */
export const PAIRS: Array<[string, string, string]> = [
  // Nice to know
  ["revisions", "maintenance", "How many rounds of changes would you expect before launch, and will you want support after it?"],
  // Needed to start
  ["shipping", "returns", "Where will you deliver and what will it cost, and can customers return or exchange items?"],
  ["taxes", "stock_orders", "For each new order, do you need a tax invoice, for example with GST, and who updates the stock?"],
  ["product_content", "brand_refs", "Will you supply the product photos and descriptions, and do you have a logo and brand colours?"],
  ["content_owner", "brand_refs", "Will you supply the text and photos, and do you already have a logo and brand colours?"],
  ["cms", "hosting_domain", "Will your team update the site themselves, and do you already have a domain and hosting?"],
  ["purpose", "acceptance", "What should this project achieve for you, and how will you judge that it is finished?"],
  ["platforms", "store_accounts", "Should the app work on iPhone, Android or both, and do you have Apple and Google developer accounts?"],
  ["accounts", "admin", "Will people need to log in, and who on your team will keep the content up to date?"],
  ["data", "hosting", "Is there existing data to move across, and do you have a preferred place to host it?"],
  ["integrations", "data", "Which existing tools should it connect to, and is there any data to move across?"],
  ["style_refs", "formats_usage", "Which designs do you like the look of, and where will yours be used, print or web?"],
  ["tone", "audience_topics", "Who are the readers, and how should the writing sound to them?"],
  ["review_publish", "acceptance", "Who will review and publish the drafts, and when do you count a piece as finished?"],
  // Needed to quote: only when nothing else makes room
  ["payment_methods", "customer_accounts", "How will customers pay: UPI, cards or cash on delivery, and can they check out without an account?"],
  ["budget", "payment_terms", "What budget range do you have in mind, and can you pay part of it in advance?"],
  ["products", "platform", "How many products will you sell, and should the store run on Shopify, WooCommerce or something custom?"],
  ["core_features", "accounts", "What must people be able to do in it, and will they need to log in?"],
  ["core_features", "users_roles", "Who will use the system, and what must each of them be able to do?"],
  ["content_types", "quantity", "What kind of content do you need, and roughly how many pieces?"],
  ["assets", "concepts_revisions", "Which design items do you need, and how many rounds of changes would you expect?"],
  ["deadline", "budget", "When do you need this finished, and what budget range do you have in mind?"],
];

export const PAIR_TEXTS = new Set(PAIRS.map(([, , text]) => text));

/** The client's words, short enough to quote inside a question. No ellipsis: cut at a word. */
const quoteShort = (s: string, words = 8) => {
  const w = s.trim().replace(/[.?!,;:]+$/, "").replace(/[“”"]/g, "").split(/\s+/);
  const cut = w.slice(0, words).join(" ");
  // Never ends on "… for running it but".
  return `“${w.length > words ? cut.replace(/(?:\s+(?:and|but|or|so|for|the|a|an|to|of|in|with|by|because))+$/i, "") : cut}”`;
};
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** The question for one Unclear point: about the client's own words, not the topic in general. */
function unclearQuestion(item: ReviewItem, type: ProjectType): string {
  const quote = item.quote!;
  const field = findField(type, item.checklistField);
  if (item.checklistField === "budget") {
    const currency = currencyQuestion(item);
    if (currency) return currency;
    const money = extractMoney(quote)[0] ?? extractMoney(`Budget ${quote}`)[0];
    if (money) return `Is ${quoteShort(quote)} your ceiling, or is there room to move?`;
  }
  if (item.checklistField === "deadline") {
    const date = extractDates(quote)[0];
    if (item.reason?.startsWith("The deadline is counted")) return `The deadline is counted from ${quoteShort(quote)}. Which exact date must the work be ready by?`;
    if (date?.iso && date.day && !date.past) return `Is ${longDate(date.iso)} a firm deadline, ${date.noYear ? "and is that for launch or handover" : "or can it move"}?`;
    if (date) return `What exact calendar date do you mean by ${quoteShort(quote)}?`;
  }
  const vague = detectVagueTerms(quote)[0];
  if (item.feature || (item.category === "features" && vague?.groupId === "hedge")) {
    const plain = quote.replace(/^(maybe|perhaps|possibly|probably|ideally)\s+/i, "");
    return `Should ${quoteShort(plain)} definitely be part of this project?`;
  }
  // "about 600 products": the number is open, not the budget.
  if (vague?.groupId === "approx" && item.checklistField !== "budget") return `Do you have an exact number for ${quoteShort(quote)}?`;
  if (vague) return vague.ask;
  if (field) return field.question;
  return `Could you say more about what you mean by ${quoteShort(quote)}?`;
}

/** One specific question for one open point. Always passes questionProblems. */
export function questionForItem(item: ReviewItem, type: ProjectType): string {
  if (item.own) return item.own.question; // the user's own words
  const field = findField(type, item.checklistField);
  const specific =
    item.label === "unclear" && item.quote && item.quoteVerified !== false
      ? unclearQuestion(item, type)
      : (field?.question ?? `Could you share the details on this point: ${lowerFirst(item.text).split(/\s+/).slice(0, 11).join(" ").replace(/[.?!,;:]+$/, "")}?`);
  if (questionProblems(specific).length === 0) return specific;
  return field?.question ?? `Could you say a little more about ${quoteShort(item.quote ?? item.text, 6)}?`;
}

const BUDGET_LEAD = /^(?:our |my |the )?budget(?: is)?:? /i;

/**
 * A shared question about topics the client has already said something about: it asks about their
 * date, amount or number, never for it again. Null when they gave nothing to ask about.
 */
function sharedQuestion(a: Group, b: Group, short = false): string | null {
  const said = (g: Group) => (g.lead?.label === "unclear" ? g.lead.quote : undefined);
  if (a.field === "deadline" && b.field === "budget") {
    const date = extractDates(said(a) ?? "")[0];
    const quote = said(b);
    const money = quote && (extractMoney(quote)[0] ?? extractMoney(`Budget ${quote}`)[0]);
    if (!date && !money) return null;
    const firm = date?.iso && date.day && !date.past && !a.lead?.reason?.startsWith("The deadline is counted");
    const when = firm ? `Is ${longDate(date.iso!)} a firm deadline` : date ? `What exact date do you mean by ${quoteShort(short ? date.text : said(a)!)}` : "When do you need this finished";
    const currency = money ? currencyQuestion(b.lead!, "clause") : null;
    if (currency) return `${when}, and ${currency}?`;
    return `${when}, and ${money ? `is ${quoteShort(quote!.replace(BUDGET_LEAD, ""), 5)} your ceiling` : "what budget range do you have in mind"}?`;
  }
  if (a.field === "budget" && b.field === "payment_terms") {
    const quote = said(a);
    if (!quote || !(extractMoney(quote)[0] ?? extractMoney(`Budget ${quote}`)[0])) return null;
    const currency = currencyQuestion(a.lead!, "advance");
    if (currency) return currency;
    return `Is ${quoteShort(quote.replace(BUDGET_LEAD, ""), 5)} your ceiling, and can you pay part of it in advance?`;
  }
  if (a.field === "products" && b.field === "platform" && /\d/.test(said(a) ?? "")) {
    return `How many exactly is ${quoteShort(said(a)!, 4)}, and should the store run on Shopify, WooCommerce or something custom?`;
  }
  return null;
}

type Draft = Omit<ClientQuestion, "id">;
interface Group extends Draft {
  /** The point the question is worded for. */
  lead?: ReviewItem;
  /** Checklist topic when the whole group is about one. Only these can be paired. */
  field?: string;
}

/** Open points about the same thing share one question: the most specific one. */
function groupOpen(open: ReviewItem[], type: ProjectType): Group[] {
  const groups = new Map<string, ReviewItem[]>();
  for (const i of open) {
    const field = findField(type, i.checklistField);
    const vague = !field && !i.own && i.quote ? detectVagueTerms(i.quote)[0]?.groupId : undefined;
    // Hedged features are separate decisions; two taste words ("modern", "clean") are one.
    const key = i.feature && i.label === "unclear" ? i.id : field ? field.key : vague && vague !== "hedge" && vague !== "quantity" ? `vague:${vague}` : i.id;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  return [...groups.entries()].map(([key, items]) => {
    const unclear = items.filter((i) => i.label === "unclear");
    // "ASAP, ideally before March 15": ask about the date that was given.
    const dated = unclear.find((i) => i.checklistField === "deadline" && extractDates(i.quote ?? "").length > 0);
    const lead = dated ?? unclear[0] ?? items[0];
    return {
      priority: Math.min(...items.map((i) => priorityOf(i, type))) as Priority,
      lead,
      text: questionForItem(lead, type),
      resolves: items.map((i) => i.id),
      field: findField(type, key)?.key,
    };
  });
}

/** Join two topics with a hand-written pair, one pair at a time, until the questions fit. */
function pairUp(groups: Group[], room: number, settled: ReadonlySet<string>): Group[] {
  let out = groups;
  for (const [a, b, text] of PAIRS) {
    if (out.length <= room) break;
    if (settled.has("features") && a === "core_features") continue; // it would ask for them again
    const ga = out.find((g) => g.field === a);
    const gb = out.find((g) => g.field === b);
    if (!ga || !gb) continue;
    const shared = [sharedQuestion(ga, gb), sharedQuestion(ga, gb, true)].find((q) => q && questionProblems(q).length === 0);
    const joined: Group = { priority: Math.min(ga.priority, gb.priority) as Priority, text: shared ?? text, resolves: [...ga.resolves, ...gb.resolves] };
    out = [...out.filter((g) => g !== ga && g !== gb), joined];
  }
  return out;
}

const normQ = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Build the final question list from the (possibly edited) points.
 * Model-written questions are kept when they read well and still point at open points; every open
 * point they do not cover gets its own question. Re-run on every edit.
 */
export function buildQuestions(items: ReviewItem[], type: ProjectType, modelQuestions: ClientQuestion[] = []): ClientQuestion[] {
  // Words the client never wrote (an AI quote that was not found) are for the user to check, not for the client to explain.
  const open = items.filter((i) => isOpen(i) && (i.quoteVerified !== false || findField(type, i.checklistField) !== undefined));
  const byId = new Map(open.map((i) => [i.id, i]));
  const seen = new Set<string>();
  const fromModel: Draft[] = [];

  const features = items.filter((i) => i.label === "confirmed" && i.category === "features" && !i.vague && !i.owned).length;
  const whatElse = open.length > 0 ? whatElseQuestion(items, type) : null;
  // Open points about features in general ("features" mentioned, none named), covered by that question.
  const generalFeature = (i: ReviewItem) => ["features", "core_features"].includes(i.checklistField ?? "") && (i.label === "missing" || (i.source === "rules" && !i.feature));
  const scope: Draft[] =
    whatElse && questionProblems(whatElse.text).length === 0 && (features <= SHORT_FEATURE_LIST || open.some(generalFeature) || modelQuestions.some((q) => asksForFeatures(q.text)))
      ? [{ priority: 2, text: whatElse.text, resolves: [...open.filter(generalFeature).map((i) => i.id), ...whatElse.resolves].slice(0, 20) }]
      : [];

  for (const q of modelQuestions) {
    const resolves = q.resolves.filter((id) => byId.has(id));
    const text = q.text.trim();
    // Everything it asked about is settled, or it does not read well enough to send: skip it.
    if (resolves.length === 0 || questionProblems(text).length > 0 || hasLooseHinglish(text) || seen.has(normQ(text))) continue;
    if (asksForSettled(text, items) || asksForOwned(text, items) || offersPrice(text) || asksClientToCharge(text)) continue;
    // One of our shared questions, and half of it is settled by now: the other half gets its own.
    if (PAIR_TEXTS.has(text) && resolves.length < q.resolves.length) continue;
    if (scope.length > 0 && /\b(?:what|anything) else\b/i.test(text)) continue; // ours names the features
    seen.add(normQ(text));
    fromModel.push({ priority: Math.min(...resolves.map((id) => priorityOf(byId.get(id)!, type))) as Priority, text, resolves });
  }

  const settled = settledTopics(items);
  const build = (own: Draft[]): Draft[] => {
    const model = [...own, ...scope];
    // Two amounts or two dates are one thing to settle, so one question about them is enough.
    const asked = new Set(own.flatMap((q) => q.resolves.map((id) => byId.get(id)?.checklistField)).filter(isSingleAnswer));
    for (const t of own.flatMap((q) => asksAbout(q.text))) asked.add(t);
    const covered = new Set([...model.flatMap((q) => q.resolves), ...open.filter((i) => asked.has(i.checklistField)).map((i) => i.id)]);
    const texts = new Set(model.map((q) => normQ(q.text)));
    const groups = groupOpen(open.filter((i) => !covered.has(i.id)), type).filter((g) => !texts.has(normQ(g.text)));
    // P3 questions are only used to fill the list, so they never force a pair among P1 and P2.
    const needed = groups.filter((g) => g.priority <= 2);
    const nice = groups.filter((g) => g.priority === 3);
    const paired = pairUp(needed, MAX_QUESTIONS - model.length, settled);
    return [...model, ...paired, ...pairUp(nice, Math.max(1, MAX_QUESTIONS - model.length - paired.length), settled)];
  };
  const blockingCount = (qs: Draft[]) => qs.filter((q) => q.priority <= 2).length;
  let best = build(fromModel);
  // Too many separate questions with the model's own: our pairs may cover the same points in fewer.
  if (fromModel.length > 0 && blockingCount(best) > MAX_QUESTIONS) {
    const own = build([]);
    if (blockingCount(own) < blockingCount(best)) best = own;
  }

  // "What else?" is about points that are already Confirmed: an open point never makes way for it.
  if (blockingCount(best) > MAX_QUESTIONS) best = best.filter((q) => !scope.includes(q) || q.resolves.some((id) => byId.has(id)));

  const hasLogo = logoSettled(items);
  /** Last touches: examples that fit this project, and nothing in them that is already settled. */
  const finish = (text: string) => {
    const fitted = withPageExamples(hasLogo ? withoutLogo(text) : text, type, items);
    const known = withoutKnownExamples(fitted, items);
    return questionProblems(known).length === 0 ? known : fitted;
  };
  const category = new Map(items.map((i) => [i.id, CATEGORY_ORDER.indexOf(i.category)]));
  /** What the user always wants to know comes first among questions of the same weight. */
  const own = new Set(items.filter((i) => i.own).map((i) => i.id));
  const ownFirst = (q: Draft) => (q.resolves.some((id) => own.has(id)) ? 0 : 1);
  const catIndex = (q: Draft) => Math.min(...q.resolves.map((id) => category.get(id)!));
  return best
    .sort((a, b) => a.priority - b.priority || ownFirst(a) - ownFirst(b) || catIndex(a) - catIndex(b))
    .slice(0, MAX_QUESTIONS)
    .map(({ priority, text, resolves }, i) => ({ id: `q${i + 1}`, priority, text: finish(text), resolves }));
}
