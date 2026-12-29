import type { ProjectType } from "./types";

/** Keywords that signal each project type, with a weight. Rules go first; the model breaks ties. */
const SIGNALS: Record<Exclude<ProjectType, "other">, Array<[RegExp, number]>> = {
  website: [
    [/\bwebsites?\b/gi, 3],
    [/\bweb ?site\b/gi, 3],
    [/\blanding pages?\b/gi, 3],
    [/वेबसाइट/g, 3],
    [/\bhome ?page\b/gi, 1],
    [/\b(wordpress|squarespace|wix|webflow|shopify)\b/gi, 2],
    [/\bonline (shop|store)\b/gi, 1],
    [/\b(e-?commerce|portfolio|company|business|school|wedding|new|web) (?:web ?)?site\b/gi, 3],
  ],
  online_store: [
    [/\be-?commerce\b/gi, 5],
    [/\bonline (?:shops?|stores?|dukaan)\b|\bweb ?(?:shop|store)s?\b/gi, 5],
    [/\b(?:shopify|woo ?commerce) (?:store|shop|site|website)\b/gi, 4],
    [/\bsell(?:ing)?\b[^.!?\n]{0,40}\bonline\b|\bonline (?:sell(?:ing)?|sales|bech\w*)\b/gi, 4],
    [/\bd2c\b/gi, 3],
    [/\b(?:shopify|woo ?commerce|magento|bigcommerce)\b/gi, 2],
    [/\b(?:shopping )?cart\b/gi, 2],
    [/\bcheckout\b/gi, 1],
    [/\bproducts?\b/gi, 1],
    [/\bcatalog(?:ue)?s?\b/gi, 1],
    [/\b(?:shops?|stores?|dukaan)\b/gi, 1],
  ],
  mobile_app: [
    [/\bmobile apps?\b/gi, 3],
    [/\b(ios|android)\b/gi, 2],
    [/\b(iphone|ipad)\b/gi, 2],
    [/\b(app store|play store|google play)\b/gi, 2],
    [/\bpush notifications?\b/gi, 2],
    [/\bapps?\b/gi, 1],
    [/ऐप|एप/g, 3],
  ],
  web_app: [
    [/\bweb ?apps?\b/gi, 3],
    [/\b(saas|portal|dashboard|platform|internal tool|crm|system)\b/gi, 2],
    [/\b(log ?in|user accounts?|admin panel)\b/gi, 1],
  ],
  design_branding: [
    [/\blogos?\b|लोगो/gi, 3],
    [/\b(branding|brand identity|visual identity|rebrand)\b/gi, 3],
    [/\b(packaging|colou?r palette|style guide|brand guidelines|business cards?)\b/gi, 2],
    [/\b(typography|illustrations?)\b/gi, 1],
  ],
  content: [
    [/\b(blog posts?|articles?|copywriting|copywriter)\b/gi, 3],
    [/\b(newsletters?|social media posts?|captions?|video scripts?|case stud(y|ies))\b/gi, 2],
    [/\bwords\b/gi, 1],
    [/\b\d+ (?:instagram |insta )?reels?\b|\blikhwan\w*/gi, 2],
  ],
};

/**
 * Phrases that mention a project type without making it the deliverable,
 * e.g. "we already have a logo" in an app request. They count against that type.
 */
const ALREADY_HAVE = /\b(already have|we have|existing|our current)\s+(an?\s+)?(\w+\s+){0,3}?(logo|website|app|brand(ing)?|colou?rs?|shop|store)\b/gi;

/** "A logo for our online store", "an app for my shop": the store is who it is for, not what is made. */
const FOR_A_STORE = /\b(?:logos?|branding|packaging|labels?|apps?|posts?|articles?|photos?|descriptions?|ads|captions?)\b[^.!?\n]{0,30}\bfor (?:my|our|an?|the) (?:[\w-]+ ){0,2}(?:stores?|shops?)\b/i;

/** Below this, words like "shop" and "products" only describe the business. */
const STORE_FROM = 4;

export interface ProjectTypeGuess {
  type: ProjectType;
  scores: Record<ProjectType, number>;
  /** False when two types are close or nothing matched: the model's opinion is used as tie-breaker. */
  confident: boolean;
}

export function detectProjectType(text: string): ProjectTypeGuess {
  const scores: Record<ProjectType, number> = {
    website: 0,
    online_store: 0,
    mobile_app: 0,
    web_app: 0,
    design_branding: 0,
    content: 0,
    other: 0,
  };
  for (const [type, signals] of Object.entries(SIGNALS) as Array<[Exclude<ProjectType, "other">, Array<[RegExp, number]>]>) {
    for (const [re, w] of signals) {
      const n = text.match(re)?.length ?? 0;
      // A shop is named by what it does, not by how often: "products" five times is still one hint.
      scores[type] += Math.min(n, type === "online_store" ? 1 : 3) * w;
    }
  }
  for (const m of text.matchAll(ALREADY_HAVE)) {
    const thing = m[4].toLowerCase();
    if (thing === "logo" || thing.startsWith("brand") || thing.startsWith("colo")) scores.design_branding -= 3;
    if (thing === "website") scores.website -= 3;
    if (thing === "app") scores.mobile_app -= 1;
    if (thing === "shop" || thing === "store") scores.online_store -= 6;
  }
  if (FOR_A_STORE.test(text)) scores.online_store -= 6;
  // An online store is a website that sells, so whatever says "website" speaks for it too.
  if (scores.online_store >= STORE_FROM) scores.online_store += Math.max(0, scores.website);

  const ranked = (Object.entries(scores) as Array<[ProjectType, number]>)
    .filter(([t]) => t !== "other")
    .sort((a, b) => b[1] - a[1]);
  const [first, second] = ranked;
  if (first[1] <= 0) return { type: "other", scores, confident: false };
  const confident = first[1] >= 3 && first[1] - second[1] >= 2;
  return { type: first[0], scores, confident };
}

/** Final type: user override > confident rules > model tie-breaker > rules best guess. */
export function resolveProjectType(
  rules: ProjectTypeGuess,
  modelType: ProjectType | undefined,
  override: ProjectType | undefined,
): ProjectType {
  if (override) return override;
  if (rules.confident) return rules.type;
  if (modelType) return modelType;
  return rules.type;
}
