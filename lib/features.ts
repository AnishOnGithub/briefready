import { hinglishRemovals } from "./removals";
import type { ProjectType, Span } from "./types";

/**
 * Feature, platform and page extraction by rule.
 *
 * A feature is something people do ("book classes") or a named part of the product
 * ("contact form", "push notifications"). Bare nouns ("members", "classes") are not features.
 * Every hit is its own point with its own quote.
 */
export type FeatureKey =
  | "booking" | "payments" | "ordering" | "accounts" | "tracking" | "chat" | "notifications" | "upload"
  | "search" | "maps" | "admin" | "reviews" | "blog" | "contact_form" | "newsletter" | "multilingual"
  | "analytics" | "export" | "gallery" | "calendar" | "other";

export interface FeatureHit {
  key: FeatureKey;
  quote: string;
  span: Span;
  /** "maybe", "if possible", "ideally": mentioned but not decided. */
  hedged: boolean;
}

/** Words that cannot start the name of a product part. */
const NOT_A_PART = "(?:the|a|an|our|my|your|their|and|or|with|for|of|to|in|on|also|need|want|add|have|has|like|this|that|each|every|is|are|be|it|we|you|show|see|please|some|any|online shop)";
const PART_WORD = String.raw`(?!${NOT_A_PART}\b)[a-z][a-z-]+`;

/** Named product parts. Order matters: the first match on a phrase wins. */
const LEXICON: Array<[FeatureKey, RegExp]> = [
  ["contact_form", /\b(?:online )?(?:contact|enquiry|inquiry|quote|lead|feedback|sign-?up|registration|admission|application|order|booking) forms?\b/gi],
  ["booking", /\b(?:(?:online|table|class|appointment|room|event|ticket) (?:booking|reservation|scheduling)s?|booking (?:system|form|page|calendar|engine|feature)|appointment scheduling|online appointments?)\b/gi],
  ["payments", /\b(?:(?:online|card|upi|in-app|secure) payments?|payment gateway|pay(?:ment)? by card|checkout|razorpay|stripe|paypal|paytm|upi|(?<!\b(?:advance|final|first|second|next|full) )payments?(?! (?:terms|schedule|stages|milestones|in advance)\b))\b/gi],
  ["booking", /\bbooking(?=\s+(?:bhi\s+|system\s+)?(?:chahiye|add|honi|hona|daal|laga))/gi],
  ["ordering", /\b(?:online (?:(?:(?!(?:and|or|to|in|for|the|my|our|a|we|i|they|aur|ya|se|store|shop)\b)[a-z]+ )?orders?\b|(?:[a-z]+ ){0,2}ordering|shop|store)|shopping cart|gift voucher shop|cart)\b/gi],
  ["newsletter", /\b(?:newsletter(?: sign-?up)?|mailing list|email sign-?up)\b/gi],
  ["accounts", /\b(?:user accounts?|member accounts?|customer accounts?|(?:user |member |staff |customer |google |social )?log-?ins?|sign-?ups?|(?:user |online )?registration|otp)\b/gi],
  ["notifications", /\b(?:push notifications?|(?:sms|email|whatsapp|text) (?:notifications?|reminders?|alerts?|updates?)|notifications?|reminders?)\b/gi],
  ["chat", /\b(?:live chat|chatbot|in-app (?:chat|messaging)|whatsapp (?:chat|button|integration)|chat (?:feature|support|function))\b/gi],
  ["admin", /\b(?:admin (?:panel|dashboard|area|login|section)|(?:admin |staff |sales |reporting |analytics )?dashboards?|back ?office|cms)\b/gi],
  ["maps", /\b(?:(?:live |offline |interactive )?(?:gps )?maps?(?= of|\b)|store locator|live location|gps tracking|google maps?|directions)\b/gi],
  ["search", /\b(?:search (?:bar|function|feature|box|filters?)|(?:product |search )?filters?|product search)\b/gi],
  ["reviews", /\b(?:(?:customer|client|user|product) (?:reviews?|ratings?|testimonials?)|testimonials?|reviews and ratings|star ratings?)\b/gi],
  ["blog", /\b(?:blog(?: section| page)?|news section)\b(?! posts?)/gi],
  ["multilingual", /\b(?:multi-?lingual|multi-?language|bilingual|(?:two|three|\d) languages|(?:hindi|english|marathi|tamil|telugu|kannada|bengali|gujarati|urdu|french|german|dutch|spanish|portuguese|italian|arabic|welsh) and (?:hindi|english|marathi|tamil|telugu|kannada|bengali|gujarati|urdu|french|german|dutch|spanish|portuguese|italian|arabic|welsh)(?: versions?)?)\b/gi],
  ["analytics", /\b(?:google analytics|analytics|(?:sales|monthly|weekly|usage) reports?|reporting)\b/gi],
  ["tracking", /\b(?:(?:order|progress|workout|delivery|attendance|habit|inventory|stock) (?:tracking|tracker|management))\b/gi],
  ["upload", /\b(?:(?:file|photo|image|document|video) uploads?)\b/gi],
  ["export", /\b(?:(?:csv|excel|pdf) exports?|export to (?:csv|excel|pdf))\b/gi],
  ["gallery", /\b(?:(?:photo|image|video|project) gallery|gallery|instagram feed)\b/gi],
  ["calendar", /\b(?:(?:class|weekly|events?) (?:timetable|calendar|schedule))\b/gi],
  // Any two or three word name that ends in a product part: "countdown timer", "online donations page".
  ["other", new RegExp(String.raw`\b(?!${NOT_A_PART}\b)(?:${PART_WORD} ){1,2}(?:button|timer|calculator|widget|section|chart|wish ?list|directory|forum|quiz|library|generator|results page|donations? page|profiles?|feed|leaderboard|scores|alerts|price list|size guide|faq|cash on delivery)\b|\b(?:cash on delivery|size guide|notice ?board|gift cards?|loyalty (?:scheme|program(?:me)?|points)|results page|donations? page|price list|wishlist|subscriptions(?! (?:fees?|costs?|plans?)))\b`, "gi")],
];

/** What a verb is about, so "track their workouts" and "progress tracking" share a key. */
const VERBS: Array<[FeatureKey, RegExp]> = [
  ["booking", /^(?:re)?(?:book|reserve|schedule)\b/i],
  ["payments", /^(?:pay (?:by|with|via|through) (?:card|upi|cash|stripe|paypal|razorpay|paytm|invoice)|pay|checkout|check out|donate|subscribe)\b/i],
  ["ordering", /^(?:(?:re)?order|buy|purchase|sell|shop)\b/i],
  ["accounts", /^(?:log ?in|sign ?in|sign ?up|register(?! (?!for|with|as|online)[a-z])|create (?:an? |their )?(?:account|profile))\b/i],
  ["tracking", /^(?:track|monitor|record|log)\b/i],
  ["chat", /^(?:chat|message|talk to)\b/i],
  ["notifications", /^(?:(?:get|receive|send) (?:push |sms |email |whatsapp |automatic )?(?:notifications?|reminders?|alerts?)|notify|remind)\b/i],
  ["upload", /^(?:upload|attach|submit)\b/i],
  ["search", /^(?:search|filter|find|browse|sort)\b/i],
  ["reviews", /^(?:rate|review|leave (?:a )?(?:reviews?|ratings?|feedback))\b/i],
  ["admin", /^(?:manage|update|edit|approve|assign|add|delete|publish)\b/i],
  ["export", /^(?:export|download|print)\b/i],
  ["other", /^(?:show|display|calculate|register|pick|vote|reply|swap|invite|see|view|check|compare|share|invite|join|cancel|renew|request|choose|select|customi[sz]e|save|follow|watch|listen|read|learn|list|get|receive|send|create|generate|scan|redeem|raise|report|apply|contact|enquire|collect|play|post)\b/i],
];

/** Kinds of people: a list, plus the endings most job and role names share ("technicians", "tutors"). */
const PERSON =
  String.raw`users?|customers?|members?|clients?|patients?|students?|parents?|kids|children|visitors?|guests?|people|residents?|tenants?|participants?|applicants?|staff|admins?|team|reps?|coaches|they|sides|everyone|(?:receptionist|manager|rider|driver|teacher|owner|editor)|(?!orders|filters|numbers|letters|headers|flyers|posters|stickers|papers|folders|covers|offers|errors|colors|sensors|vouchers|computers|servers|vectors)[a-z]{3,}(?:ers|ors|ists|ians|yees)`;

/** The same verbs after "the team" or "the rider": approves, books. */
const VERB_FORMS = VERBS.map(([key, re]) => ({ key, re: new RegExp(re.source.replace(/\\b$/, "(?:e?s)?\\b"), "i") }));

/**
 * Words that introduce what the product must let people do. "you" and "we" are left out after
 * "can" ("can you build", "can we launch") because those are about the work, not the product.
 */
const ABILITY = new RegExp(
  [
    String.raw`\b(?:be |been )?able to\s+`,
    String.raw`\b(?:lets?|allow(?:s|ing)?|enable(?:s)?|help(?:s)?)\s+(?:the |our |my )?[a-z]+(?:\s[a-z]+)?\s(?:to\s)?`,
    String.raw`\b(?:${PERSON})\s(?:(?:can|could|should|must|will|may|needs? to|wants? to|have to|has to|to)\s(?:also\s)?(?:be able to\s)?)?`,
    String.raw`\b(?:app|tool|system|platform|portal|software)\s(?:to|where)\s`,
    String.raw`\b(?:app|site|website|system|platform|portal|it)\s(?:should|must|needs? to|could|has to)\s(?:also\s)?(?=(?:show|send|display|remind|notify|calculate|generate|track|export)\b)`,
    String.raw`\bfeatures?(?: like| such as|:)\s+`,
  ].join("|"),
  "gi",
);
const BULLET = /^[ \t]*(?:[-*•–]|\d+[.)])[ \t]+(?:(?:users?|customers?|members?) (?:can |should )?)?/gim;
/** One to three words before "dekh sake", "kar paye", "ho jaye", "karna hai" and the like. */
const HINGLISH =
  /(?:^|[\s,.])(?!(?:apni|apna|apne|aur|bhi|ke|ki|ka|ko|se|to|jo|ye|yeh|sab|website|app|live|launch|ready|kaam|start|complete|finish|contact|call)\b)((?:(?!(?:apni|apna|apne|aur|bhi|ko|sab)\b)[a-z]+\s){1,4}(?:dekh|kar|le|de|bhej|daal|bana|chun|ho)\s(?:sak(?:e|ein|en|te|ta|ti)|pa(?:ye|aye|yen)|ja(?:ye|aye|yega)|jaye))\b(?!\s+(?:to+h?\s+(?:add|laga|daal|dal|kar|bana)|kya\b))/gi;
/** "June tak ho jaye", "Republic Day se pehle live ho jaye": when it is due, not what it does. */
const HINGLISH_DUE = /\b(?:tak|pehle|live|launch|ready|complete|finish|taiyaa?r|jaldi|shuru|khatam|kaam|decide|final|hazaa?r|lakh|budget|paise)\b/i;
/** "fees online pay ho", "customer apna slot book kare", "donation lene ka option". */
const HINGLISH_DOES =
  /\b((?:(?!(?:customers?|users?|clients?|students?|members?|parents|patients?|log|apni|apna|apne|aur|bhi|ko|ka|ki|ke|se|jo|jisme|jismein|wo|woh|sab|sake|sakein|kare|karein|ho|app|website|site|admin)\b)[a-z]+\s){0,2}(?:book|order|pay|upload|download|track|register|donate|subscribe)\s(?:kar(?:e|ein|en|na ho|ne ka option|ne ki facility)|ho(?= |[.,;!?]|$)))(?!\s(?:chuk|gay|raha|rahi))\b|\b((?:(?!(?:apni|apna|apne|aur|bhi|ek|ka|ki|ke)\b)[a-z]+\s){1,2}(?:lene|dene|dekhne|bhejne)\ska\soption)\b/gi;
const HINGLISH_KEYS: Array<[RegExp, FeatureKey]> = [[/\btrack/i, "tracking"], [/\border/i, "ordering"], [/\bbook/i, "booking"], [/\b(?:pay|payment|fees|upi)/i, "payments"], [/\bchat/i, "chat"], [/\blog ?in/i, "accounts"], [/\bupload/i, "upload"]];

const MONTH_NAME = String.raw`\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b`;

const HEDGE = /\b(maybe|perhaps|possibly|probably|might|ideally|if possible|if you can|nice to have|would be nice|could also|somehow|eventually|later on|optional(?:ly)?|not sure|or something|down the line|phase (?:2|two)|if (?:the )?budget allows|shayad|baad (?:mein|me)|ho sake to+h?|agar ho sake|is fine if|would also be nice)\b/i;
const NEGATED = /\b(?:no|not|don'?t|doesn'?t|do not|does not|without|never|instead of|rather than|already have|currently|can no longer|unable to)\b[^,.;!?\n]*$/i;

const DETERMINER = String.raw`(?:the|a|an|their|our|your|his|her|my|all|any|some|new|which|for|with|back)`;
/** Verb plus its object: up to three words, stopping before the next clause. */
const STOP = String.raw`(?:and|or|then|so|before|after|when|while|if|but|because|through|via|using|from|on|in|at|by|to|with|for|without|every|is|are|was|online)`;
const OBJECT = new RegExp(String.raw`^\s+online\b|^\s+(?:which|who|how|what|when)(?:\s+[\p{L}\p{N}'’-]+){1,7}|^(?:\s+${DETERMINER}\b)*(?:\s+(?!${STOP}\b)[\p{L}\p{N}'’&-]+){1,3}(?:\s+online\b)?`, "iu");

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** Where the sentence (or bullet line) around an offset starts and ends. */
export function sentenceAround(text: string, at: number): Span {
  let start = at;
  while (start > 0 && !/[.!?;\n]/.test(text[start - 1])) start--;
  let end = at;
  while (end < text.length && !/[.!?;\n]/.test(text[end])) end++;
  return { start, end: Math.min(text.length, end + 1) };
}

/**
 * A hedge applies to the list entry it stands in ("see the menu and maybe order cakes": only the
 * second), to the whole sentence when it opens or closes it, and never across sentences.
 */
export function isHedged(text: string, span: Span): boolean {
  const s = sentenceAround(text, span.start);
  const sentence = text.slice(s.start, s.end);
  if (new RegExp(`^[\\s\\-•*]*(?:and |also |but |then )?${HEDGE.source}`, "i").test(sentence)) return true;
  if (new RegExp(`${HEDGE.source}\\s*[.!?]*\\s*$`, "i").test(sentence)) return true;
  const before = text.slice(s.start, span.start);
  const cut = Math.max(before.lastIndexOf(","), ...[...before.matchAll(/\b(?:and|or|but)\b/gi)].map((m) => m.index), 0);
  const rest = text.slice(span.end, s.end);
  const next = rest.search(/,|\b(?:and|but)\b/i);
  return HEDGE.test(before.slice(cut)) || HEDGE.test(next === -1 ? rest : rest.slice(0, next));
}

/** What follows "with", "need" or "it should have", up to the end of the clause. */
const LIST = /\b(?:with|needs?|want|include|includes|including|(?:should|must|will|would) (?:also )?have|add)\s+([^.;:!?\n]{8,160})/gi;
/** One entry of such a list that could name a feature: one to three plain words. */
const LIST_ENTRY = /^\s*(?:(?:a|an|the|some|our|also)\s+)*((?!(?:logos?|photos?|images?|pages?|text|content|home|about|contact|website|site|app|colou?rs?|domain|hosting|budget|we|you|it|they|that|which|so|to|from|for|not|iphone|android|ios|help)\b)[a-z][a-z-]+(?:\s(?!(?:and|or|to|for|from|with|without|that|which|so|is|are|in|on|by|of|at)\b)[a-z][a-z-]+){1,2})\s*$/i;

/** Sign-offs, greetings and contact details are never features. */
const NOISE_LINE = /^\s*(?:thanks|thank you|regards|kind regards|best|cheers|hi|hello|hey|dear)\b[^.\n]{0,40}$/i;

export function extractFeatures(text: string): FeatureHit[] {
  const hits: FeatureHit[] = [];
  // "admin panel ki zarurat nahi hai": Hinglish says no after the thing, so NEGATED can't see it.
  const unwanted = hinglishRemovals(text).map((r) => r.span);
  const add = (key: FeatureKey, start: number, end: number) => {
    const span = { start, end };
    if (unwanted.some((u) => overlaps(u, span))) return;
    if (hits.some((h) => overlaps(h.span, span))) return;
    const s = sentenceAround(text, start);
    if (NOISE_LINE.test(text.slice(s.start, s.end))) return;
    if (NEGATED.test(text.slice(s.start, start))) return;
    hits.push({ key, quote: text.slice(start, end), span, hedged: isHedged(text, span) });
  };

  // 1. Things people can do: "Members can book classes, see the timetable and get reminders."
  for (const m of text.matchAll(ABILITY)) {
    let at = m.index + m[0].length;
    for (let guard = 0; guard < 12; guard++) {
      const lead = text.slice(at).match(/^\s*(?:(?:also|easily|quickly|just|then|maybe|perhaps|possibly|ideally|to|can|should|and)\s+)*/i)![0].length;
      const rest = text.slice(at + lead, at + lead + 120);
      const verb = VERB_FORMS.map(({ key, re }) => ({ key, m: rest.match(re) })).find((v) => v.m);
      if (!verb?.m) break;
      const object = rest.slice(verb.m[0].length).match(OBJECT)?.[0] ?? "";
      const end = at + lead + verb.m[0].length + object.length;
      // "see" or "get" with nothing after it says nothing; "log in" and "pay" stand alone.
      // "customer reviews" is a noun: the -s forms count only with an object ("the team approves them").
      const alone = !["other", "admin", "tracking", "search"].includes(verb.key) && !/(?<!acces)(?:ws|ts|ks|ys|rs|es)$/i.test(verb.m[0]);
      // "get it every week" names nothing; "approves them" still says what happens.
      const named = !(/^get\b/i.test(verb.m[0]) && /^\s+(?:it|them|this|that|one)$/i.test(object));
      if (named && (object || alone)) add(verb.key, at + lead, end);
      // Continue with the next entry of the same list, skipping the tail of this one.
      const tail = text.slice(end).match(/^[^,.;!?\n]*?(?:,\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+)/i);
      if (!tail) break;
      at = end + tail[0].length;
    }
  }

  // "- save recipes": a bullet that starts with a verb is something the product does.
  for (const m of text.matchAll(BULLET)) {
    const at = m.index + m[0].length;
    const line = text.slice(at, at + 120).split("\n")[0];
    const verb = VERBS.map(([key, re]) => ({ key, m: line.match(re) })).find((v) => v.m);
    const object = verb?.m && line.slice(verb.m[0].length).match(OBJECT)?.[0];
    if (verb?.m && object) add(verb.key, at, at + verb.m[0].length + object.length);
  }
  // Hinglish: "attendance dekh sake", "online order ho jaye", "UPI payment bhi add kar do".
  for (const m of text.matchAll(HINGLISH_DOES)) {
    const said = m[1] ?? m[2];
    if (!HINGLISH_DUE.test(said)) add(HINGLISH_KEYS.find(([re]) => re.test(said))?.[1] ?? "other", m.index + m[0].length - said.length, m.index + m[0].length);
  }
  for (const m of text.matchAll(HINGLISH)) if (!HINGLISH_DUE.test(m[1]) && !new RegExp(MONTH_NAME, "i").test(m[1])) add(HINGLISH_KEYS.find(([re]) => re.test(m[0]))?.[1] ?? "other", m.index + m[0].length - m[1].length, m.index + m[0].length);

  // 2. Named parts of the product, wherever they stand.
  for (const [key, re] of LEXICON) for (const m of text.matchAll(re)) add(key, m.index, m.index + m[0].length);

  // 3. The rest of a list that holds a known part: "with live scores, match alerts and a fantasy league".
  for (const m of text.matchAll(LIST)) {
    let at = m.index + m[0].length - m[1].length;
    const entries = m[1].split(/(,\s*(?:and\s+|or\s+)?|\s+(?:and|plus)\s+)/i).flatMap((part, i) => {
      const start = at;
      at += part.length;
      return i % 2 ? [] : [{ start, end: start + part.length }];
    });
    if (entries.length < 2 || !entries.some((e) => hits.some((h) => overlaps(h.span, e)))) continue;
    for (const e of entries) {
      const name = text.slice(e.start, e.end).match(LIST_ENTRY);
      if (name) add("other", e.start + name[0].length - name[1].length, e.start + name[0].length);
    }
  }

  // One point per named feature: "payments" twice is still one feature. Distinct actions all stay.
  // "Maybe a photo blog" and later "yes, add the photo blog": the plain mention counts, unless it is
  // a bare word like "payment", which may be about something else.
  const plain = (h: FeatureHit) => !h.hedged && /\s/.test(h.quote);
  const seen = new Set<string>();
  return hits
    .sort((a, b) => Number(plain(b)) - Number(plain(a)) || a.span.start - b.span.start)
    .filter((h) => {
      const id = ["other", "admin", "search", "contact_form", "upload"].includes(h.key) ? `${h.key}:${h.quote.toLowerCase()}` : h.key;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .sort((a, b) => a.span.start - b.span.start);
}

/** Feature lists make sense for things that are built, not for logos or articles. */
export const hasFeatures = (type: ProjectType) => type !== "design_branding" && type !== "content";

/* ------------------------------------------------------------------ */
/* Platforms and pages                                                  */
/* ------------------------------------------------------------------ */

export interface PhraseHit {
  quote: string;
  span: Span;
  hedged: boolean;
}

const PLATFORM = String.raw`(?:ios|iphones?|ipads?|android|apple)`;
const PLATFORMS = new RegExp(String.raw`\bboth platforms\b|\b${PLATFORM}\b(?:\s*(?:,|/|&|\+|and|or|aur|ya|as well as)\s*(?:an?\s+)?${PLATFORM}\b)*`, "gi");

export function extractPlatforms(text: string): PhraseHit | null {
  let best: PhraseHit | null = null;
  for (const m of text.matchAll(PLATFORMS)) {
    const span = { start: m.index, end: m.index + m[0].length };
    const s = sentenceAround(text, m.index);
    if (NEGATED.test(text.slice(s.start, m.index))) continue;
    if (/^\s*(?:account|developer|pay\b|music)/i.test(text.slice(span.end))) continue;
    // "Half the club has iPhones, so it has to work on iPhone and Android": the fullest mention.
    const names = (q: string) => q.match(new RegExp(PLATFORM, "gi"))?.length ?? 2;
    if (!best || names(m[0]) > names(best.quote)) best = { quote: m[0], span, hedged: /\b(?:or|ya)\b/i.test(m[0]) || isHedged(text, span) };
  }
  return best;
}

const COUNT = "\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve";
const PAGES = new RegExp(
  String.raw`\b(?:${COUNT})[ -](?:(?:landing|main|separate|static|simple|single) )?pages?\b(?:\s+(?:web ?)?site)?(?:\s*[:(]\s*[^.;\n)]+\)?)?|\bpages?\s*:\s*[^.;\n]+|\b(?:one|single)[- ]pager?\b`,
  "gi",
);

export function extractPages(text: string): PhraseHit | null {
  for (const m of text.matchAll(PAGES)) {
    const quote = m[0].trimEnd();
    const span = { start: m.index, end: m.index + quote.length };
    const before = text.slice(Math.max(0, m.index - 16), m.index);
    const s = sentenceAround(text, m.index);
    if (NEGATED.test(text.slice(s.start, m.index))) continue;
    return { quote, span, hedged: /\b(around|about|roughly|approx\w*|maybe|say|up to)\s*$/i.test(before) || isHedged(text, span) };
  }
  return null;
}
