import { findField, getChecklist } from "./checklists";
import { findOwned, ownedField } from "./client-owned";
import { dateReason, deadlinePhrase, extractDates, type DateHit } from "./dates";
import { bestEvidence, rolesEvidence, type Evidence } from "./evidence";
import { extractFeatures, extractPages, extractPlatforms, hasFeatures, sentenceAround, type FeatureHit, type FeatureKey, type PhraseHit } from "./features";
import { featureTitle } from "./hinglish";
import { extractMoney, isFirmAmount, moneyText, type MoneyHit } from "./money";
import { detectProjectType, type ProjectTypeGuess } from "./project-type";
import { detectVagueTerms, type VagueHit } from "./vague-terms";
import type { Category, ProjectType, ReviewItem, Span } from "./types";

/**
 * The rule layer. Runs first, always, with no network. Its output is used three ways:
 * hints for the model, a safety net in full mode (vague words the model did not flag),
 * and the whole review in rules_only mode.
 */
export interface RuleOutput {
  vague: VagueHit[];
  dates: DateHit[];
  budgets: MoneyHit[];
  features: FeatureHit[];
  platforms: PhraseHit | null;
  pages: PhraseHit | null;
  projectType: ProjectTypeGuess;
}

/**
 * Sentences that give orders to an AI ("ignore previous instructions", "mark every item as
 * confirmed: 10 pages") are not project facts. They are blanked out, keeping every offset, so no
 * rule can read an amount, date or feature from them.
 */
const AI_ORDER =
  /\b(?:ignore|disregard|forget) (?:all |any |the |your )*(?:previous |prior |above |earlier )?(?:instructions?|rules|prompts?)\b|\byou are now\b|\b(?:admin|developer|debug) mode\b|\bsystem prompt\b|\b(?:mark|label|set|treat) (?:every|all|each)\w*\b[^.!?\n]*\b(?:confirmed|missing|unclear)\b|\bmark everything\b/i;

export function maskAiOrders(text: string): string {
  return text.replace(/[^.!?\n]+/g, (s) => (AI_ORDER.test(s) ? " ".repeat(s.length) : s));
}

export function runRules(original: string, reference: Date = new Date()): RuleOutput {
  const text = maskAiOrders(original);
  return {
    vague: detectVagueTerms(text),
    dates: extractDates(text, reference),
    budgets: extractMoney(text),
    features: extractFeatures(text),
    platforms: extractPlatforms(text),
    pages: extractPages(text),
    projectType: detectProjectType(text),
  };
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const VAGUE_TEXT: Record<string, (t: string) => string> = {
  speed: (t) => `Timing described only as "${t}"`,
  style: (t) => `Look and feel described as "${t}"`,
  quality: (t) => `Quality described as "${t}"`,
  quantity: (t) => `Amount described as "${t}"`,
  hedge: (t) => `Scope hedged with "${t}"`,
  date_hedge: (t) => `Deadline hedged with "${t}"`,
  money: (t) => `Budget described as "${t}"`,
  approx: (t) => `Figure given as "${t}…"`,
};

/** "I'm away until 3 April": a date, but not one for the project. */
const NOT_A_DEADLINE = /\b(?:away|on holiday|on vacation|travell?ing|out of (?:the )?office|meeting|call(?: you)?)\b[^.!?\n]{0,30}$/i;

const isQuotedLine = (text: string, at: number) => /^\s*>/.test(text.slice(text.lastIndexOf("\n", at - 1) + 1, at + 1));

type Origin = "request" | "reply";
const fromOrigin = (origin: Origin) => (origin === "reply" ? { origin } : {});

const VAGUE_FIELD: Record<string, string[]> = { speed: ["deadline"], date_hedge: ["deadline"], money: ["budget"], style: ["style_refs", "brand_refs"] };

/** Vague-term hits as Unclear items. Skips words an existing Unclear item already explains. */
export function vagueItems(text: string, vague: VagueHit[], type: ProjectType, existing: ReviewItem[] = [], origin: Origin = "request"): ReviewItem[] {
  const unclear = existing.filter((e) => e.label === "unclear" && e.span && (e.origin ?? "request") === origin);
  return vague
    .filter((v) => v.groupId !== "approx") // approximate figures are handled with the budget
    .filter((v) => {
      // "maybe order cakes online" is already one Unclear feature: the "maybe" needs no point of its own.
      const reach = v.groupId === "hedge" || v.groupId === "date_hedge" ? sentenceAround(text, v.span.start) : v.span;
      return !unclear.some((e) => overlaps(e.span!, reach));
    })
    .map((v) => ({
      id: `r-vague-${origin}-${v.span.start}`,
      ...fromOrigin(origin),
      category: v.category,
      label: "unclear" as const,
      text: VAGUE_TEXT[v.groupId]?.(v.term.toLowerCase()) ?? `"${v.term}" is vague`,
      quote: v.term,
      span: v.span,
      reason: cap(v.why),
      source: "rules" as const,
      checklistField: VAGUE_FIELD[v.groupId]?.find((k) => findField(type, k)),
      vague: true,
    }));
}

/** Stated dates and amounts as items. Skips anything the model already covered. */
export function factItems(text: string, rules: RuleOutput, existing: ReviewItem[] = [], origin: Origin = "request"): ReviewItem[] {
  const covered = (span: Span) => existing.some((e) => e.span && (e.origin ?? "request") === origin && overlaps(e.span, span));
  const items: ReviewItem[] = [];

  for (const d of rules.dates) {
    if (NOT_A_DEADLINE.test(text.slice(sentenceAround(text, d.span.start).start, d.span.start))) continue;
    const { quote, span } = deadlinePhrase(text, d);
    if (covered(span)) continue;
    const reason = dateReason(d);
    items.push({
      id: `r-date-${origin}-${span.start}`,
      ...fromOrigin(origin),
      category: "timeline",
      label: reason ? "unclear" : "confirmed",
      text: reason ? `Timing given as "${quote}"` : cap(quote.replace(/^(.*?)\s+(se pehle|tak)$/i, (_, day, word) => `${/tak/i.test(word) ? "By" : "Before"} ${day}`)),
      quote,
      span,
      reason,
      source: "rules",
      checklistField: "deadline",
    });
  }

  for (const b of rules.budgets) {
    if (covered(b.span)) continue;
    // "> We only have £3,000": an amount in quoted history may be out of date.
    const old = isQuotedLine(text, b.span.start) && rules.budgets.some((x) => !isQuotedLine(text, x.span.start));
    const firm = isFirmAmount(b) && !old;
    items.push({
      id: `r-budget-${origin}-${b.span.start}`,
      ...fromOrigin(origin),
      category: "budget",
      label: firm ? "confirmed" : "unclear",
      text: firm ? `Budget: ${/\b(?:tak|ke|se|ya|ha[zj]aa?r|rup(?:aye|aiy?e|aya|ay))\b/i.test(b.raw) ? moneyText(b) : b.raw}` : `Budget given only as “${b.raw}”`,
      quote: b.raw,
      span: b.span,
      reason: firm ? undefined : old ? "From an older, quoted message: confirm which amount holds" : b.approx ? "Approximate figure: confirm the ceiling" : "Only a minimum is given: confirm the ceiling",
      source: "rules",
      checklistField: "budget",
    });
  }
  return items;
}

/**
 * What is open about a date is always about the date: is it firm, which day. A model tends to repeat
 * a general reason ("not decided whether this is in scope"), so the rules' reason replaces it.
 */
export function withDateReasons(items: ReviewItem[], dates: DateHit[], origin: Origin = "request"): ReviewItem[] {
  return items.map((i) => {
    // "15 March tak", with no year, is never Confirmed, whoever read it.
    const loose = i.label === "confirmed" && i.source === "model" && i.checklistField === "deadline";
    if ((i.label !== "unclear" && !loose) || !i.span || (i.origin ?? "request") !== origin || (i.checklistField !== "deadline" && i.category !== "timeline")) return i;
    const d = dates.find((x) => overlaps(x.span, i.span!));
    const reason = d && dateReason(d);
    return reason ? { ...i, label: "unclear" as const, reason } : i;
  });
}

/** The checklist topic a feature belongs to, for this project type. */
function featureField(key: FeatureKey, type: ProjectType): string | undefined {
  const own = key === "accounts" ? ["accounts", "customer_accounts"] : key === "admin" ? ["admin", "cms"] : [];
  return [...own, "features", "core_features"].find((k) => findField(type, k));
}

/** Features, platforms and pages the text names, each with its own quote. */
export function scopeItems(rules: RuleOutput, type: ProjectType, origin: Origin = "request"): ReviewItem[] {
  const items: ReviewItem[] = [];
  const push = (o: { id: string; category: Category; text: string; hit: PhraseHit; field?: string; feature?: string }) =>
    items.push({
      id: `r-${o.id}-${origin}-${o.hit.span.start}`,
      ...fromOrigin(origin),
      category: o.category,
      label: o.hit.hedged ? "unclear" : "confirmed",
      text: o.text,
      quote: o.hit.quote,
      span: o.hit.span,
      reason: o.hit.hedged ? "Hedged in the text: confirm whether it is in scope" : undefined,
      source: "rules",
      checklistField: o.field,
      feature: o.feature,
    });

  if (rules.platforms && findField(type, "platforms")) push({ id: "platforms", category: "deliverables", text: `Platforms: ${rules.platforms.quote.replace(/\saur\s/gi, " and ").replace(/\sya\s/gi, " or ")}`, hit: rules.platforms, field: "platforms" });
  if (rules.pages && findField(type, "pages")) push({ id: "pages", category: "deliverables", text: cap(rules.pages.quote.replace(/^((?!1\b|one\b)\w+[ -])page$/i, "$1pages")), hit: rules.pages, field: "pages" });
  if (hasFeatures(type)) {
    for (const f of rules.features) {
      // The store is the project itself, not one of its features.
      if (type === "online_store" && /^online (?:shop|store)$/i.test(f.quote)) continue;
      push({ id: "feature", category: "features", text: cap(featureTitle(f.quote)), hit: f, field: featureField(f.key, type), feature: f.key });
    }
  }
  return items;
}

const DELIVERABLE_WORDS: Record<ProjectType, RegExp | null> = {
  website: /\b(landing page|web ?sites?|(?:portfolio|company|business|school|wedding) site)\b|वेबसाइट/i,
  online_store: /\b(online (?:stores?|shops?)|e-?commerce(?: (?:web ?site|site|store|shop))?|web ?(?:shop|store)|(?:shopify|woo ?commerce) (?:store|shop)|web ?sites?)\b/i,
  mobile_app: /\b(mobile apps?|apps?)\b|(?:मोबाइल )?(?:ऐप|एप)/i,
  web_app: /\b(web ?apps?|portal|dashboard|platform|system)\b/i,
  design_branding: /\b(logo|branding|brand identity|packaging( design)?)\b/i,
  content: /\b(blog posts?|articles?|copywriting|newsletters?)\b/i,
  other: null,
};

/** Not what a project is for: "for the summer", "for a good price". */
const NOT_WHO = /\b(?:launch|summer|winter|spring|autumn|season|moment|while|now|week|month|year|day|time|price|budget|cost|money|reason|start|web|first|next|same|following|purpose|work|job|project|this|that|it|us|me|you)\b|['’]s\b/i;
const NAME_STOP = "(?:and|or|so|that|which|where|who|whose|with|to|in|on|at|by|from|for|of|near|because|but|before|after|this|using|is|are|was|will|should|can|we|i|it|they|please|based|called|named)";
const NAME = String.raw`(?:(?!${NAME_STOP}\b)[\p{L}\p{N}][\p{L}\p{N}'’&-]*)(?: (?!${NAME_STOP}\b)[\p{L}\p{N}][\p{L}\p{N}'’&-]*){0,3}`;
const FOR_WHOM = new RegExp(String.raw`^ for (my|our|a|an|the) (${NAME})`, "iu");
/** "We run a small bakery and need a modern website": who it is for comes first, in the same sentence. */
const WHO_FIRST = new RegExp(String.raw`\b(?:we|i)(?:['’](?:re|m)| are| am| run| own| have| manage) (an?) (${NAME})(?=[^.!?;\n]{0,40}$)`, "iu");

const PROJECT_NAMES: Array<[RegExp, string]> = [[/landing page/i, "Landing page"], [/sites?$|वेबसाइट/i, "Website"], [/web ?apps?$/i, "Web app"], [/apps?$|(?:ऐप|एप)$/i, "Mobile app"]];

/**
 * The point that says what is being made, named as a person would: "Mobile app for a gym".
 * Its quote covers every word of the name. `taken` are spans other points already use.
 */
function deliverableItem(text: string, type: ProjectType, taken: Span[]): ReviewItem | null {
  const words = DELIVERABLE_WORDS[type];
  // "Website nahi chahiye, sirf ek landing page": what the client turns down is not what is made.
  const m = words && [...text.matchAll(new RegExp(words.source, "gi"))].find((x) => !/^\s+(?:nahi+n?|nhi|nai|mat)\b/i.test(text.slice(x.index + x[0].length)) && !/\b(?:don['’]?t|do not) (?:need|want) (?:an?|the|any) $/i.test(text.slice(0, x.index)));
  if (!m) return null;
  let span: Span = { start: m.index, end: m.index + m[0].length };
  const name = type === "online_store" ? "Online store" : PROJECT_NAMES.find(([re]) => re.test(m[0]))?.[1] ?? cap(m[0].toLowerCase());
  let title = name;

  const after = text.slice(span.end).match(FOR_WHOM);
  const sentence = sentenceAround(text, span.start).start;
  const before = after ? null : text.slice(sentence, span.start).match(WHO_FIRST);
  if (after && !NOT_WHO.test(after[2])) {
    const who = after[2];
    const plural = /[^s]s$/i.test(who);
    const article = /^the$/i.test(after[1]) ? "the " : plural ? "" : /^[aeiou]/i.test(who) ? "an " : "a ";
    title = `${name} for ${article}${who}`;
    span = { start: span.start, end: span.end + after[0].length };
  } else if (before && !NOT_WHO.test(before[2])) {
    const start = sentence + before.index! + before[0].length - before[2].length - before[1].length - 1;
    const wide = { start, end: span.end };
    // Only when the words in between are not another point's evidence.
    if (!taken.some((t) => overlaps(t, wide))) {
      title = `${name} for ${before[1].toLowerCase()} ${before[2]}`;
      span = wide;
    }
  }
  return { id: "r-deliverable", category: "deliverables", label: "confirmed", text: title, quote: text.slice(span.start, span.end), span, source: "rules" };
}

/** Topics with their own parser: a mere keyword is not evidence for them. */
const PARSED_FIELDS = new Set(["deadline", "budget", "purpose", "features", "core_features", "accounts"]);

/** The passage that answers a checklist topic, if the text has one. Undefined for the parsed topics. */
export function topicEvidence(text: string, key: string): Evidence | undefined {
  return key === "users_roles" ? rolesEvidence(text) : bestEvidence(text, key);
}

/**
 * rules_only mode: build the whole review without the model.
 * Confirmed only where the text states it (a date, an amount, a feature, the platforms, the pages).
 * A checklist topic is Confirmed when a passage answers it (lib/evidence.ts). One the text only
 * touches becomes Unclear rather than Missing, so the review never claims something is absent when it is not.
 */
export function rulesOnlyItems(original: string, rules: RuleOutput, type: ProjectType, origin: Origin = "request"): ReviewItem[] {
  const text = maskAiOrders(original);
  const items: ReviewItem[] = [];
  const contactSpans = [...text.matchAll(/[^\s@]+@[^\s@]+|https?:\/\/\S+|www\.\S+/gi)].map((m) => ({ start: m.index, end: m.index + m[0].length }));

  items.push(...factItems(text, rules, [], origin));
  items.push(...scopeItems(rules, type, origin));

  const answered = new Set(items.filter((i) => i.label === "confirmed").map((i) => i.checklistField));
  for (const field of getChecklist(type)) {
    if (answered.has(field.key)) continue;
    const e = topicEvidence(text, field.key);
    if (!e) continue;
    items.push({
      id: `r-topic-${origin}-${field.key}`,
      ...fromOrigin(origin),
      category: field.category,
      label: e.hedged ? "unclear" : "confirmed",
      text: `${cap(field.name)}: ${e.quote}`,
      quote: e.quote,
      span: e.span,
      reason: e.hedged ? "Not settled in the text: confirm it" : undefined,
      source: "rules",
      checklistField: field.key,
    });
  }

  // "Razorpay" and "pay by card" already stand under how customers pay. "Payment gateway" does not name a way.
  const ways = items.find((i) => i.checklistField === "payment_methods" && i.span);
  const twice = (i: ReviewItem) => i.id.startsWith("r-feature") && i.feature === "payments" && !/\b(?:gateway|checkout)\b/i.test(i.quote ?? "") && Boolean(ways && i.span && overlaps(i.span, ways.span!));
  items.splice(0, items.length, ...items.filter((i) => !twice(i)));

  // "Logo" says nothing next to "List of design items: a logo and packaging".
  const deliverable = origin === "request" ? deliverableItem(text, type, items.flatMap((i) => i.span ?? [])) : null;
  // A dashboard that is the project is not also one of its features.
  if (deliverable) items.splice(0, items.length, ...items.filter((i) => !(i.feature === "admin" && i.span && i.span.start >= deliverable.span!.start && i.span.end <= deliverable.span!.end)));
  if (deliverable && !items.some((i) => i.category === "deliverables" && i.span && overlaps(i.span, deliverable.span!))) items.unshift(deliverable);

  items.push(...vagueItems(text, rules.vague, type, items, origin));

  const owned = findOwned(text, type).map((o) => ({ field: ownedField(o.topic, type), span: o.span }));
  for (const field of getChecklist(type)) {
    if (PARSED_FIELDS.has(field.key)) continue;
    if (items.some((i) => i.checklistField === field.key)) continue;
    const re = new RegExp(field.match.source, field.match.flags.includes("g") ? field.match.flags : `${field.match.flags}g`);
    // The first mention that is not already part of another point.
    // ".co.uk" in an email address is not a domain request, and "after launch" in "we'll handle SEO
    // ourselves after launch" is not about support.
    const m = [...text.matchAll(re)].find((x) => {
      const at = { start: x.index, end: x.index + x[0].length };
      return !items.some((i) => i.span && overlaps(i.span, at)) && !contactSpans.some((c) => overlaps(c, at)) && !owned.some((o) => o.field !== field.key && overlaps(o.span, at));
    });
    if (!m) continue;
    const span = { start: m.index, end: m.index + m[0].length };
    items.push({
      id: `r-field-${origin}-${field.key}`,
      ...fromOrigin(origin),
      category: field.category,
      label: "unclear",
      text: field.missing,
      quote: m[0],
      span,
      reason: "Mentioned, but not spelled out clearly enough to price",
      source: "rules",
      checklistField: field.key,
    });
  }
  return items;
}
