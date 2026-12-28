import { hash } from "./ids";
import { sentenceCase } from "./settled";
import type { ExclusionDecision, ProjectType, ReviewItem, ScopeSuggestion, VersionItem } from "./types";

/**
 * "Out of scope (confirm with client)": things clients often assume are part of the price.
 *
 * The rules list the common ones for each project type and leave out whatever the client did mention.
 * The AI may suggest a few more. None of it is a fact about the project, so nothing here is ever
 * Confirmed: the user decides, one by one, and what is undecided prints as a question.
 */
export interface Assumption {
  key: string;
  /** Singular, so that "is … included?" reads well. */
  text: string;
  /** Why it is worth settling, in one line. */
  reason: string;
  /** The client spoke of it, so it is no silent assumption. */
  said: RegExp;
  /** The checklist topic about the same thing. A stated answer there settles it. */
  field?: string;
}

const A = (a: Assumption) => a;

const hostingRenewal = A({ key: "renewals", text: "Domain and hosting renewal after year 1", reason: "Both are billed again every year", said: /\b(?:renew\w*|(?:pay|pays|paying) for (?:the )?hosting)\b/i });
const seo = A({ key: "seo", text: "SEO beyond the basic setup", reason: "Ranking higher in Google is ongoing work", said: /\b(?:seo|rank\w*|keywords?|search engines?)\b/i, field: "seo" });
const updates = A({ key: "updates", text: "Regular updates after launch", reason: "Text, price and photo changes add up over the months", said: /\b(?:maintenance|maintain|ongoing|after launch|support plan|monthly support|retainer)\b/i, field: "maintenance" });
const photoWords = /\b(?:photos?|photographs?|photography|photo ?shoot|pictures?|images?)\b/i;

export const ASSUMPTIONS: Record<ProjectType, Assumption[]> = {
  website: [
    A({ key: "photography", text: "Product or stock photography", reason: "Photo shoots and image licences cost extra", said: photoWords, field: "content_owner" }),
    A({ key: "copy", text: "Writing the page text", reason: "Clients often expect the text to come with the pages", said: /\b(?:copywrit\w*|copy|texts?|wording|content)\b/i, field: "content_owner" }),
    hostingRenewal,
    seo,
    updates,
  ],
  online_store: [
    A({ key: "photography", text: "Product photography", reason: "Photo shoots and image licences cost extra", said: photoWords, field: "product_content" }),
    A({ key: "copy", text: "Writing the product and page text", reason: "Clients often expect the text to come with the pages", said: /\b(?:copywrit\w*|descriptions?|texts?|wording)\b/i, field: "product_content" }),
    A({ key: "data_entry", text: "Adding every product to the store", reason: "Entering products one by one takes hours", said: /\b(?:upload|enter|add|import|migrat\w*)\b[^.!?\n]{0,30}\bproducts?\b/i }),
    hostingRenewal,
    seo,
    updates,
  ],
  mobile_app: [
    A({ key: "store_fees", text: "Paying for the App Store and Play Store accounts", reason: "Apple charges every year, Google once", said: /\b(?:developer accounts?|(?:app|play) store (?:accounts?|fees?))\b/i, field: "store_accounts" }),
    A({ key: "backend_hosting", text: "The monthly cost of the server behind the app", reason: "It is billed for as long as the app runs", said: /\b(?:host\w*|servers?|backend|cloud)\b/i }),
    A({ key: "admin_panel", text: "A web panel to manage the app", reason: "It is almost a second product to build", said: /\b(?:admin|dashboard|back ?office|web panel|control panel)\b/i }),
    A({ key: "os_updates", text: "Keeping up with new iOS and Android versions", reason: "Each new version can need fixes", said: /\b(?:os updates?|new versions?|maintenance|maintain|ongoing)\b/i, field: "maintenance" }),
  ],
  web_app: [
    A({ key: "server_cost", text: "The monthly hosting cost", reason: "It is billed for as long as the system runs", said: /\b(?:host\w*|servers?|cloud|aws|azure|vercel)\b/i, field: "hosting" }),
    A({ key: "data_entry", text: "Moving your existing data in", reason: "Old spreadsheets usually need cleaning first", said: /\b(?:data|spreadsheets?|excel|csv|migrat\w*|import\w*)\b/i, field: "data" }),
    A({ key: "training", text: "Training for the people who will use it", reason: "Sessions and guides take time to prepare", said: /\b(?:train\w*|onboarding|tutorials?|user guides?)\b/i }),
    A({ key: "mobile_version", text: "A separate mobile app", reason: "A web app in a phone browser is not the same thing", said: /\b(?:mobile|phones?|ios|iphone|android)\b/i }),
    A({ key: "updates", text: "New features after launch", reason: "Requests keep coming once people use it", said: /\b(?:maintenance|maintain|ongoing|after launch|support plan|retainer)\b/i, field: "maintenance" }),
  ],
  design_branding: [
    A({ key: "printing", text: "Printing", reason: "Design files are not printed copies", said: /\b(?:print|prints|printed|printing|printer)\b/i }),
    A({ key: "extra_concepts", text: "Any concept beyond the agreed number", reason: "Every extra direction is new design work", said: /\b(?:extra|more|additional|unlimited) (?:concepts?|options?|directions?|designs?)\b/i }),
    A({ key: "other_sources", text: "Source files for unrelated assets", reason: "Older or unused designs are often asked for later", said: /\bsource files?\b/i }),
    A({ key: "licences", text: "Paid fonts and stock images", reason: "Licences are bought in the client’s name", said: /\b(?:licen[cs]\w*|stock (?:photos?|images?)|paid fonts?)\b/i }),
  ],
  content: [
    A({ key: "images", text: "Images for each piece", reason: "Finding or making images is separate work", said: photoWords }),
    A({ key: "publishing", text: "Uploading and formatting on the site", reason: "Publishing takes time with every piece", said: /\b(?:publish\w*|upload\w*|post (?:it|them))\b/i, field: "review_publish" }),
    A({ key: "seo", text: "Keyword research", reason: "It comes before the writing and takes its own time", said: /\b(?:seo|keywords?)\b/i, field: "seo" }),
    A({ key: "translation", text: "A translation into another language", reason: "It is priced per language", said: /\b(?:translat\w*|bilingual|languages?)\b/i }),
  ],
  other: [
    A({ key: "third_party", text: "The cost of licences and outside services", reason: "Someone has to pay these bills", said: /\b(?:licen[cs]\w*|subscriptions?|third[- ]party)\b/i }),
    A({ key: "travel", text: "Travel to your location", reason: "Visits take time and money", said: /\b(?:travel\w*|on[- ]site|visits?|venue|location)\b/i }),
    A({ key: "support", text: "Help after the work is handed over", reason: "Small requests keep coming after the end", said: /\b(?:maintenance|support|ongoing|afterwards)\b/i }),
  ],
};

export const MAX_SUGGESTIONS = 3;

export interface Exclusion {
  id: string;
  text: string;
  reason: string;
  by: "rules" | "ai";
  /** "open": the user has not decided. "out": marked as not included. */
  status: "open" | "out";
}

const SMALL = new Set("a an and any for from in into of on or the to with your their its our beyond after every each".split(" "));
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((w) => w.length > 1 && !SMALL.has(w)).map((w) => w.replace(/(?<=\w{3})s$/, ""));
/** Do nearly all words of `a` appear in `b`? */
const inside = (a: string, b: string) => {
  const [x, y] = [words(a), new Set(words(b))];
  return x.length > 0 && x.filter((w) => y.has(w)).length >= x.length * 0.75;
};

const suggestionKey = (s: ScopeSuggestion) => `ai-${hash(words(s.text).sort().join(" "))}`;
/** The point in Deliverables that marking an exclusion as included adds. */
export const includedId = (id: string) => `u-in-${id}`;

export interface ExclusionInput {
  type: ProjectType;
  /** Everything the client wrote. */
  text: string;
  items: ReviewItem[];
  suggestions?: ScopeSuggestion[];
  decisions?: ExclusionDecision[];
}

export function buildExclusions({ type, text, items, suggestions = [], decisions = [] }: ExclusionInput): Exclusion[] {
  const stated = items.filter((i) => i.label !== "missing" && !i.id.startsWith("u-in-"));
  const all = `${text}\n${stated.map((i) => i.text).join("\n")}`;
  const settled = new Set(stated.filter((i) => i.label === "confirmed").map((i) => i.checklistField));
  const status = new Map(decisions.map((d) => [d.id, d.status]));
  // Something the user decided stays, also when a later message mentions it.
  const rules = ASSUMPTIONS[type].filter((a) => status.has(a.key) || !(a.said.test(all) || (a.field && settled.has(a.field))));
  const known = ASSUMPTIONS[type];
  const taken = new Set<string>();
  const extra = suggestions
    .filter((s) => {
      const id = suggestionKey(s);
      // Already listed, or already said by the client.
      if (taken.has(id) || known.some((a) => a.said.test(s.text) || inside(s.text, a.text)) || inside(s.text, all)) return status.has(id);
      taken.add(id);
      return true;
    })
    .slice(0, MAX_SUGGESTIONS);

  return [
    ...rules.map((a) => ({ id: a.key, text: a.text, reason: a.reason, by: "rules" as const })),
    ...extra.map((s) => ({ id: suggestionKey(s), text: sentenceCase(s.text), reason: s.reason, by: "ai" as const })),
  ].flatMap((e) => {
    if (status.get(e.id) === "dismissed" || items.some((i) => i.id === includedId(e.id))) return [];
    return [{ ...e, status: status.get(e.id) === "out" ? ("out" as const) : ("open" as const) }];
  });
}

/** What marking it as included adds to the review: the user's own word, under Deliverables. */
export const includedPoint = (e: Exclusion): ReviewItem => ({ id: includedId(e.id), category: "deliverables", label: "confirmed", text: e.text, source: "user" });

/** What an agreed version remembers of the things left out. */
export const agreedOut = (exclusions: Exclusion[]): VersionItem[] => exclusions.filter((e) => e.status === "out").map((e) => ({ id: `x-${e.id}`, category: "constraints", text: `Not included: ${e.text}` }));
