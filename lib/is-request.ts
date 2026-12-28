import { extractFeatures, extractPages } from "./features";
import { extractMoney } from "./money";
import { maskAiOrders } from "./rules";

/**
 * Is this a client asking for work at all? A soft check by rule, before any review: it only leads to
 * a notice with "Analyse anyway", so when in doubt the text passes.
 */

/** Things people hire someone to make. One of these is nearly always in a real request. */
const THING =
  /\b(?:web ?-?sites?|sites?|web ?pages?|landing pages?|home ?page|web ?shops?|web ?stores?|online (?:shops?|stores?|booking|ordering|portal)|e-?commerce|shopify|wordpress|woocommerce|apps?|application|software|portal|dashboard|saas|crm|erp|chatbot|logos?|branding|rebrand\w*|brand (?:identity|guide|book)|packaging|brochures?|flyers?|posters?|banners?|business cards?|letterheads?|illustrations?|graphics?|infographics?|animations?|mock-?ups?|wireframes?|blog(?: posts?)?|articles?|newsletters?|copywrit\w+|proofread\w*|transcri\w+|translat\w+|subtitles?|captions?|reels?|social media|seo|ads? campaign|google ads|podcasts?|voice-?overs?|photo ?shoots?|catalogues?|catalogs?|e-?books?|portfolios?|sell\b[^.!?\n]{0,40}\bonline|online bechna|ui|ux)\b/i;
/** The same, but also everyday words: they count only when something is being ordered. */
const EVERYDAY = /\b(?:shops?|stores?|design\w*|videos?|films?|photos?|photograph\w*|content|system|platform|tools?|pages?|website|menus?|labels?|presentations?|slides?|reports?|scripts?|books?|covers?|models?|drawings?|workshops?|templates?|spreadsheets?|automation|integration|database|campaigns?|dukaan)\b/i;
/** Asking someone to make or do it. */
const ORDER =
  /\b(?:need(?:s|ed)?|want(?:s|ed)?|looking (?:for|to)|would (?:like|love)|we['’]?d (?:like|love)|i['’]?d (?:like|love)|require\w*|build|make|create|design(?:ed)?|develop\w*|redesign\w*|redo|revamp|refresh|set ?up|launch\w*|quote|hire|freelancer|budget|(?:help|assist) (?:us|me|with)|how much|cost|price|chah?iy?e\w*|chahta|chahte|banana hai|banan[ai]|banwana|bana ?(?:do|na|ke|kar)?|banao|karwana|kitna|please|pls|plz)\b/i;
/** General questions that have nothing to do with a project. */
const CHAT =
  /\b(?:weather|temperature today|joke|poem|story about|song lyrics|recipe|horoscope|capital of|who (?:is|was|won|invented)|what (?:is|are|was) the (?:best|meaning|capital|time|date|difference|score)|what['’]s the (?:best|time|date|score|meaning)|how old|how are you|are you (?:an? )?(?:ai|human|robot|bot)|translate this|solve|homework|essay)\b/i;

const letters = (s: string, re: RegExp) => s.match(re)?.length ?? 0;

export function isProjectRequest(original: string): boolean {
  const text = maskAiOrders(original).replace(/\bhttps?:\/\/\S+|\S+@\S+/g, " ");
  // Hindi, Arabic, Chinese: the word lists cannot read it, so they cannot judge it either.
  if (letters(original, /\p{L}/gu) > 0 && letters(original, /[a-z]/gi) < letters(original, /\p{L}/gu) / 2) return true;
  const ordered = ORDER.test(text);
  const chat = CHAT.test(text);
  if (THING.test(text) && (ordered || !chat)) return true;
  const priced = extractMoney(text).length > 0;
  if (EVERYDAY.test(text) && (ordered || priced || extractPages(text)) && !chat) return true;
  // No name for the thing, but what it must do, with an order or a price: "customers should book online, budget 20k".
  const does = extractFeatures(text).length;
  return does > 0 && (ordered || does > 1 || priced);
}
