import type { ProjectType, ReviewItem } from "./types";

/**
 * The examples inside a question ("for example home, about, services, contact"). They come from the
 * kind of project, and anything the client already confirmed is left out of them.
 */

/** Page examples by project type. Only types with a page question are listed. */
const PAGES: Partial<Record<ProjectType, string>> = { website: "home, about, services, contact", online_store: "home, shop or catalogue, product page, cart, checkout" };
const FOOD_PAGES = "home, about, menu, contact";
const FOOD = /\b(?:bakery|bakers?|restaurants?|caf[eé]s?|coffee (?:shop|house|roastery)|bistro|pizzeria|pizza|diner|dhaba|tiffin|catering|caterers?|food|sweet shop|mithai|menus?|takeaways?|pubs?|patisserie|ice cream|cakes?)\b/i;

const GENERIC_PAGES = PAGES.website!;
/** "Which pages do you need, for example …?" with pages this kind of business has. */
export function withPageExamples(question: string, type: ProjectType, items: ReviewItem[]): string {
  if (!question.includes(GENERIC_PAGES)) return question;
  const food = type === "website" && items.some((i) => i.label !== "missing" && FOOD.test(`${i.text} ${i.quote ?? ""}`));
  return question.replace(GENERIC_PAGES, food ? FOOD_PAGES : (PAGES[type] ?? GENERIC_PAGES));
}

/** What an example in a question is about, and the words that show the client settled it. */
const TOPICS: Array<{ example: RegExp; said: RegExp }> = [
  { example: /\b(?:pay|payments?|payment gateway|checkout|stripe|razorpay|paypal|upi)\b/i, said: /\b(?:pay|pays|paying|payments?|checkout|stripe|razorpay|paypal|paytm|upi|cash on delivery)\b/i },
  { example: /\b(?:booking|bookings|appointments?|reservations?)\b/i, said: /\b(?:re)?(?:book|books|booking|bookings|reserv\w+|appointments?|calendly|opentable)\b/i },
  { example: /\b(?:online )?(?:shop|store|ordering)\b/i, said: /\b(?:online (?:shop|store|orders?|ordering)|e-?commerce|cart|checkout|order (?:cakes|online))\b/i },
  { example: /\b(?:contact |enquiry )?forms?\b/i, said: /\bforms?\b/i },
  { example: /\b(?:log ?ins?|accounts?)\b/i, said: /\b(?:log ?ins?|log in|sign ?(?:in|up)|accounts?)\b/i },
  { example: /\bblog\b/i, said: /\bblog\b/i },
  { example: /\bcrm\b/i, said: /\b(?:crm|hubspot|salesforce|zoho)\b/i },
  { example: /\b(?:stock|inventory)\b/i, said: /\b(?:stock|inventory)\b/i },
  { example: /\b(?:newsletters?|mailing list|email marketing)\b/i, said: /\b(?:newsletters?|mailing list|mailchimp)\b/i },
  { example: /\blogo\b/i, said: /\blogo\b/i },
  { example: /\bpackaging\b/i, said: /\bpackaging\b/i },
  { example: /\bbusiness cards?\b/i, said: /\bbusiness cards?\b/i },
  { example: /\bcolou?rs?\b/i, said: /\b(?:colou?rs?|palette)\b/i },
];

const settledText = (items: ReviewItem[]) => items.filter((i) => i.label === "confirmed" && !i.vague).map((i) => `${i.text} ${i.quote ?? ""}`);
const isSettled = (example: string, said: string[]) => {
  const topics = TOPICS.filter((t) => t.example.test(example));
  return topics.length > 0 && topics.every((t) => said.some((s) => t.said.test(s)));
};

const TOOLS_QUESTION = "Does it need to connect to any tools you already use, like payments or a booking system?";
const TOOLS: Array<{ name: string; ask: string }> = [
  { name: "payments", ask: "payments" },
  { name: "booking", ask: "a booking system" },
  { name: "a CRM", ask: "a CRM" },
  { name: "stock", ask: "a stock system" },
];

const joinOr = (xs: string[]) => {
  const same = xs.map((x) => x.replace(/^an? /, ""));
  const text = xs.length > 1 && xs.every((x) => /^an? /.test(x)) ? `a ${same.join(" or ")}` : xs.join(" or ");
  return text;
};

/** "…, like payments or a booking system?", "…, for example home, about or contact?" */
/** "Where would you like it hosted?" holds no example. */
const TAIL = /,?(?<!\b(?:would|do|does|did|you|we|they|to|don['’]t)(?: (?:you|we|they|users|customers|people|clients))?)\s+(like|such as|for example|for instance|e\.g\.,?)\s+([^?]+)\?$/i;

/** The question without examples the client already confirmed. */
export function withoutKnownExamples(question: string, items: ReviewItem[]): string {
  const said = settledText(items);
  if (question === TOOLS_QUESTION) {
    const known = TOOLS.filter((t) => isSettled(t.ask, said));
    if (known.length === 0) return question;
    const left = TOOLS.filter((t) => !known.includes(t)).slice(0, 2).map((t) => t.ask);
    const like = left.length > 0 ? `, like ${joinOr(left)}` : "";
    return known.length === 1 ? `Apart from ${known[0].name}, does it need to connect to any tools you already use${like}?` : `Does it need to connect to any other tools you already use${like}?`;
  }
  const tail = question.match(TAIL);
  // A page called "checkout" is still a page to agree on when payments are settled.
  if (!tail || /\bpages\b/i.test(question)) return question;
  const examples = tail[2].split(/,\s*(?:or\s+|and\s+)?|\s+or\s+/).map((x) => x.trim()).filter(Boolean);
  const left = examples.filter((e) => !isSettled(e, said));
  if (left.length === examples.length) return question;
  const base = question.slice(0, tail.index).replace(/^(Which|What)\s+(?!other\b)(?=\w+)/i, "$1 other ").replace(/\bany (?!other\b)/i, "any other ");
  if (left.length === 0) return `${base}?`;
  const list = left.length === 1 ? left[0] : `${left.slice(0, -1).join(", ")} or ${left.at(-1)}`;
  return `${base}${tail[0].startsWith(",") ? "," : ""} ${tail[1]} ${list}?`;
}
