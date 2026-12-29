import { hasHinglish, plainTitle } from "./hinglish";
import type { ProjectType, ReviewItem } from "./types";

/**
 * Keeps the question list from asking for what the client already said: which topics are settled,
 * whether an AI-written question is about one of them, and the question that names the features
 * already given ("Besides booking classes and tracking workouts, what else should the app do?").
 */

const FEATURE_LIST = new Set(["features", "core_features"]);

/** How a question about each topic is usually worded. Narrow on purpose: a miss only keeps a question. */
const ASKS: Record<string, RegExp> = {
  features: /\b(?:which|what)\b(?!.*\b(?:besides|else|other)\b).*\b(?:features?|functions?|functionality)\b|\bmain things\b|\bwhat\b.*\b(?:should|must|will|do|can|need)\b.*\b(?:be able to do|(?:app|site|website|system|it) do)\b/i,
  platforms: /\b(?:ios|android|iphones?|which platforms?|what platforms?)\b(?!.*\baccounts?\b)/i,
  pages: /\b(?:which|what|how many)\b(?:\s\w+)?\s(?:web ?)?pages\b/i,
  budget: /\b(?:what|do you have|is there|how much)\b.*\b(?:budget|to spend)\b|\byour ceiling\b/i,
  deadline: /^(?:by )?(?:when|what date|which date)\b.*\b(?:live|launch\w*|finish\w*|ready|deliver\w*|complet\w*)\b|\b(?:do you have|is there|what is)\b.*\b(?:deadline|launch date)\b|\ba firm deadline\b|\bexact (?:calendar )?date\b/i,
  payment_terms: /\b(?:pay(?:ment)?s?\b.*\b(?:in advance|up ?front|instal?ments|stages)|advance payment|payment (?:schedule|terms))\b/i,
  revisions: /\b(?:rounds? of (?:changes|revisions?|feedback)|revision rounds?|how many revisions?)\b/i,
  brand_refs: /\bdo you (?:already )?have\b.*\b(?:logo|brand)/i,
};

const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu, " ").split(/\s+/).filter(Boolean);
const SMALL = /^(?:a|an|the|their|our|my|your|his|her|its|any|some|all)$/;
/** "Members can", "Should have a", "users should be able to": the part before what the product does. */
const LEAD = /^(?:(?:and|also|please)\s+)*(?:(?:the |our |my )?(?:app|site|website|system|platform|portal|it|they|users?|members?|customers?|clients?|people|staff|patients?|students?|parents?|visitors?|guests?|we|i)\s+)?(?:(?:can|could|should|must|will|need(?:s)?(?: to)?|want(?:s)?(?: to)?|has to|have to|to)\s+)?(?:(?:be able to|have|include|get|with)\s+)?(?:(?:a|an|the|their|our|my)\s+)?/i;

const featureItems = (items: ReviewItem[]) => items.filter((i) => i.label === "confirmed" && i.category === "features" && !i.vague && !i.owned);
const core = (i: ReviewItem) => (i.quote ?? i.text).trim().replace(/[.,;:!?]+$/, "").replace(LEAD, "");

/** Topics with a Confirmed point and nothing left open. */
export function settledTopics(items: ReviewItem[]): Set<string> {
  const topic = (i: ReviewItem) => (i.checklistField && FEATURE_LIST.has(i.checklistField) ? "features" : i.checklistField);
  const open = new Set(items.filter((i) => i.label !== "confirmed").map(topic));
  const out = new Set(items.filter((i) => i.label === "confirmed").map(topic).filter((t): t is string => t !== undefined && !open.has(t)));
  // One hedged feature does not reopen the question of what the stated ones are.
  if (featureItems(items).length > 0) out.add("features");
  return out;
}

/** The client spoke of their logo ("we already have a logo"), whatever else about the look is open. */
export const logoSettled = (items: ReviewItem[]) => items.some((i) => i.label === "confirmed" && /\blogo\b/i.test(i.quote ?? i.text));

/** A question of ours that asks for a logo, asking for the look alone. */
export const withoutLogo = (question: string) =>
  question
    .replace(/\bdo you already have a logo and brand colours\?/i, "could you share designs you like the look of?")
    .replace(/^Do you have a logo, brand colours, or examples of designs you like\?/i, "Could you share two or three designs whose look you like?");

/** Topics an AI-written question already asks about in its own words, whichever point it was written for. */
export const asksAbout = (question: string): string[] => ["revisions", "payment_terms"].filter((t) => ASKS[t].test(question));

export const asksForFeatures = (question: string) => ASKS.features.test(question);

/** Does this question ask for something the client already gave? */
export function asksForSettled(question: string, items: ReviewItem[]): boolean {
  const settled = settledTopics(items);
  if (logoSettled(items) && ASKS.brand_refs.test(question)) return true;
  if (Object.entries(ASKS).some(([topic, re]) => settled.has(topic) && re.test(question))) return true;
  // "Should members be able to book classes in the app?" when booking is Confirmed.
  const after = question.match(/^(?:should|do|does|will|would|can|could)\b.*?\b(?:able to|want to|need to|have|include)\s+(.+)$/i)?.[1];
  if (!after) return false;
  const asked = words(after).filter((w) => !SMALL.test(w));
  return featureItems(items).some((i) => {
    const known = words(core(i)).filter((w) => !SMALL.test(w));
    return known.length > 0 && known.every((w, n) => asked[n] === w) && asked.length <= known.length + 3;
  });
}

const VERBS =
  /^(?:book|rebook|reserve|schedule|pay|check ?out|donate|subscribe|order|buy|purchase|sell|shop|log ?in|sign ?in|sign ?up|register|create|track|monitor|record|log|chat|message|talk|receive|send|notify|remind|upload|attach|submit|search|filter|find|browse|sort|rate|review|leave|manage|update|edit|approve|assign|add|delete|publish|export|download|print|show|display|calculate|pick|vote|reply|swap|invite|see|view|compare|share|join|cancel|renew|request|choose|select|customi[sz]e|save|follow|watch|listen|read|learn|list|generate|scan|redeem|apply|contact|collect|play|post|take|give|attempt|solve|check|edit|get|make|reach|call|talk)\b/i;
/** "contact form", "search bar": the first word is also a verb, but here it names a part of the product. */
const PART = /^\w+(?: \w+)? (?:forms?|page|bar|button|box|section|support|feature|function|history|filters?|tracking|panel|list|updates?|alerts?)$/i;
const ALSO_NOUN = /^(?:contact|order|search|review|chat|download|share|print|post|sort|view|register|pay|message|record)\b/i;
const DOUBLED = /^(?:log|swap|chat|submit|shop|plan|get|set|scan|cancel)$/;

function gerund(verb: string): string {
  const v = verb.toLowerCase();
  if (v === "cancel") return "cancelling";
  if (DOUBLED.test(v)) return `${v}${v.at(-1)}ing`;
  if (/[^eoy]e$/.test(v)) return `${v.slice(0, -1)}ing`;
  return `${v}ing`;
}

const gerunds = new Set("book order pay track chat upload browse view manage update share buy sell see send receive rate search download create schedule reserve".split(" ").map(gerund));

/** Names that keep their capital inside a sentence. */
const PROPER = /^(?:Instagram|Facebook|Google|WhatsApp|Whatsapp|Apple|Stripe|Razorpay|PayPal|Paypal|Paytm|Shopify|YouTube|LinkedIn|Hindi|English|Marathi|Tamil|Telugu|Bengali|Gujarati|Punjabi|Kannada|Urdu|French|German|Spanish|Italian|Arabic|Welsh)\b/;
export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) && !PROPER.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
export const sentenceCase = (s: string) => {
  const t = s.trim().replace(/[.,;:]+$/, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
};
/** The title of a point, as it can stand in a sentence. The client's own words only ever appear in quotation marks. */
const titleOf = (i: ReviewItem) => plainTitle(i.text.trim()).replace(/\s*\([^)]*\)/g, "").replace(/[.,;:!?]+$/, "").replace(LEAD, "");

/** "Members can track their workouts" → "tracking workouts"; "Should have a contact form" → "the contact form". */
function featurePhrase(i: ReviewItem): string | null {
  // "push notifications before a class starts": the name of the feature is enough.
  const text = titleOf(i).split(/\s+(?:before|after|when|while|so|that|which|where|because|if|for|from|by|via|through|without|using)\s/i)[0].trim();
  if (/^(?:online )?payments?$/i.test(text)) return "taking payments";
  if (/^(?:razorpay|stripe|paypal|paytm|upi)$/i.test(text)) return `taking payments through ${text.length < 4 ? text.toUpperCase() : text.charAt(0).toUpperCase() + text.slice(1)}`;
  if (/^(?:log|sign) ?in$/i.test(text)) return `${text.slice(0, -2).trim().toLowerCase()}${/^log/i.test(text) ? "g" : ""}ing in`;
  const w = text.split(/\s+/);
  // "See before and after pics" cut at "before": a verb alone names nothing.
  if (w.length === 1 && /^(?:see|view|show|share|add|get|leave|send|find|make|manage|update|choose|select)$/i.test(text)) return null;
  // "Payments: UPI, cards", "fees ka hisaab": not a name that fits in an English sentence.
  if (/[,;:/]/.test(text) || hasHinglish(text)) return null;
  if (!text || w.length > 6 || /^(?:pages?|forms?|buttons?|features?|sections?|lists?)$/i.test(text)) return null;
  // "Shipping is UK only", "drivers find and pay": a sentence, not a name.
  if (/\s(?:is|are|was|were|has|must|should|will|can)\s/i.test(text)) return null;
  if (!VERBS.test(text) && (/\sand\s/i.test(text) || (w.length > 2 && VERBS.test(w.slice(1).join(" ")) && !PART.test(text)))) return null;
  // "Booking classes": already in the form we need.
  if (/^[a-z]+ing\s/i.test(text) && !PART.test(text) && gerunds.has(w[0].toLowerCase())) return lowerFirst(text);
  if (!VERBS.test(text) || (ALSO_NOUN.test(text) && PART.test(text))) return `the ${lowerFirst(text)}`;
  return [gerund(w[0]), ...w.slice(1).flatMap((x) => (/^(?:our|my|your)$/i.test(x) ? ["the"] : /^(?:their|his|her|its)$/i.test(x) ? [] : [x]))].join(" ");
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** A list this short is rarely the whole product, so it is worth asking what else belongs in it. */
export const SHORT_FEATURE_LIST = 3;

/** The question that asks for the rest of the features, naming the ones already given. Null when there are none. */
export function whatElseQuestion(items: ReviewItem[], type: ProjectType): { text: string; resolves: string[] } | null {
  const given = featureItems(items);
  if (given.length === 0) return null;
  const phrases = [...new Set(given.map(featurePhrase))];
  const thing = type === "website" || type === "online_store" ? "the site" : type === "other" ? "it" : "the app";
  const named = given.length <= SHORT_FEATURE_LIST && phrases.every((p) => p !== null) ? list(phrases as string[]) : "the features you listed";
  return { text: `Besides ${named}, what else should ${thing} do?`, resolves: given.slice(0, 20).map((i) => i.id) };
}
