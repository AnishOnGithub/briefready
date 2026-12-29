import { findField } from "./checklists";
import { isHedged, sentenceAround } from "./features";
import { hinglishRemovals } from "./removals";
import type { Category, ProjectType, ReviewItem, Span } from "./types";

/**
 * "We will handle SEO ourselves", "maintenance is not needed", "hosting hum khud dekh lenge": the client
 * says that a topic is theirs, or that nobody has to do it. That settles it, so it is Confirmed, it is
 * out of scope, and there is nothing left to ask.
 *
 * Only a plain statement counts. A topic that is merely named ("SEO", "basic SEO setup"), asked about
 * ("should we do SEO ourselves?"), hedged or tied to an "if" is left alone, and so is one the client
 * also asks for in the same or a later message.
 */
export type OwnedBy = "client" | "not_needed";
export const OWNED_TEXT: Record<OwnedBy, string> = { client: "Handled by the client", not_needed: "Not needed" };

interface Topic {
  key: string;
  /** As it stands in the brief: "SEO: Handled by the client". */
  name: string;
  noun: string;
  /** The checklist topic it answers: the first one this project type has. */
  fields: string[];
  category: Category;
  /** Worth recording even when the checklist of this project type does not ask about it. */
  always?: boolean;
  only?: OwnedBy;
  /** The work itself in these project types, so never something to leave out. */
  notIn?: ProjectType[];
  /** Suggestions of lib/exclusions.ts that this statement takes the place of. */
  replaces?: string[];
}

const TOPICS: Topic[] = [
  { key: "seo", name: "SEO", noun: "seo|search engine optimi[sz]ation|(?:google|search(?: engine)?) rankings?|keyword research", fields: ["seo"], category: "technical", always: true, replaces: ["seo"] },
  { key: "maintenance", name: "Maintenance after launch", noun: "maintenance|upkeep|(?:technical )?support", fields: ["maintenance"], category: "technical", always: true, replaces: ["updates", "os_updates", "support"] },
  { key: "hosting", name: "Hosting", noun: "(?:web ?|website )?hosting|servers?", fields: ["hosting_domain", "hosting"], category: "technical", always: true, replaces: ["renewals", "server_cost", "backend_hosting"] },
  { key: "domain", name: "Domain name", noun: "domains?(?: names?)?(?: registration)?", fields: ["hosting_domain"], category: "technical", replaces: ["renewals"] },
  { key: "content", name: "Content", noun: "(?:website |web |page |site )?contents?(?: writing| creation)?", fields: ["product_content", "content_owner"], category: "content_responsibilities", always: true, notIn: ["content"], replaces: ["copy", "photography"] },
  { key: "text", name: "Text", noun: "(?:website |page |web )?(?:texts?|copy|copywriting)|(?:product )?descriptions?", fields: ["product_content", "content_owner"], category: "content_responsibilities", notIn: ["content"], replaces: ["copy"] },
  { key: "photos", name: "Photos", noun: "(?:product )?(?:photos?|photography|photo ?shoots?|images?|pictures?)", fields: ["product_content", "content_owner"], category: "content_responsibilities", replaces: ["photography", "images"] },
  { key: "brand", name: "Logo and branding", noun: "(?:logos?|branding|brand identity)(?: design)?", fields: ["brand_refs"], category: "content_responsibilities", notIn: ["design_branding"] },
  { key: "cms", name: "CMS", noun: "cms|content management(?: system)?", fields: ["cms"], category: "technical", only: "not_needed" },
  { key: "integrations", name: "Integrations", noun: "(?:third[- ]party )?integrations?", fields: ["integrations"], category: "technical" },
  { key: "shipping", name: "Shipping", noun: "shipping|deliver(?:y|ies)|couriers?|logistics", fields: ["shipping"], category: "features", only: "client" },
  { key: "returns", name: "Returns", noun: "returns?(?: and (?:refunds?|exchanges?))?|refunds?", fields: ["returns"], category: "features", only: "client" },
  { key: "taxes", name: "Taxes and invoices", noun: "tax(?:es)?|gst(?: invoic(?:es?|ing))?|invoic(?:es?|ing)|billing", fields: ["taxes"], category: "features" },
  { key: "stock", name: "Stock", noun: "(?:stock|inventory)(?: management| updates?)?", fields: ["stock_orders"], category: "features" },
  { key: "store_accounts", name: "App store accounts", noun: "(?:app|play) store (?:accounts?|submissions?|uploads?)|developer accounts?", fields: ["store_accounts"], category: "technical" },
  { key: "data", name: "Data entry and transfer", noun: "data (?:entry|migration|imports?|transfer)|migration", fields: ["data"], category: "technical", replaces: ["data_entry"] },
  { key: "publishing", name: "Publishing", noun: "publishing|uploading", fields: ["review_publish"], category: "acceptance", replaces: ["publishing"] },
  { key: "revisions", name: "Revision rounds", noun: "revisions?(?: rounds?)?", fields: ["revisions"], category: "acceptance", only: "not_needed" },
];

const topicField = (t: Topic, type: ProjectType) => t.fields.find((k) => findField(type, k));
export const ownedField = (key: string, type: ProjectType) => topicField(TOPICS.find((t) => t.key === key)!, type);
const topicsFor = (type: ProjectType) => TOPICS.filter((t) => !t.notIn?.includes(type) && (t.always || topicField(t, type)));

/* ---------------------------------- the thing: "the hosting", "SEO setup" --------------------------------- */

const LEAD = "(?:the|a|an|any|all|our|my|own|basic|ongoing|regular|monthly|yearly|annual|website|site|app|also|of|for|about|as for|regarding|bhai|to|toh|baad|(?:launch )?ke baad|after (?:the )?launch|post[- ]launch|sa(?:a)?ra|sa(?:a)?ri|sab|apna|apni|abhi|filha(?:a)?l)";
const TAIL = "(?:work|part|bit|side|stuff|setup|costs?|contract|plan|too|also|as well|separately|after (?:the )?launch|after (?:handover|delivery|go-?live)|(?:for|of) (?:the|our|this) (?:site|website|app|store|shop|system|project)|for (?:now|this)|right now|at this stage|once (?:it is|it['’]s) live|ka kaam|bhi|to|toh|abhi|filha(?:a)?l|ka|ki|ke|etc\\.?)";
/** A part of a list with one of these is a statement of its own: "you do the hosting". */
const STATEMENT = /\b(?:you|your|please|need|needs|want|is|are|will|should|we|i|can|could|must|has|have|do|does|if|aap|aapko|tum|chahiy?e|chaiy?e|hai|hain|karo|kar|dena|dijiye)\b/i;
/** "Advanced SEO is not needed" says nothing about the rest of it. */
const PART_OF_IT = /\b(?:advanced|heavy|technical|local|paid|extra|fancy|additional|special|much|dedicated|premium|professional|more|new|24\/7|customer|zyada|social media|email|blog|video)\s+$/i;

interface Named {
  topic: Topic;
  span: Span;
}
const partRe = new Map<string, RegExp>();
/** The topic a part of a list names, and nothing but that. `loose` lets other words stand before it. */
function named(part: string, at: number, topics: Topic[], loose = false): Named | null {
  for (const topic of topics) {
    const key = `${topic.key}|${loose}`;
    const re = partRe.get(key) ?? new RegExp(String.raw`^${loose ? "(.*?)" : "()"}\s*((?:${LEAD}\s+)*)(${topic.noun})((?:\s+${TAIL})*)\s*$`, "i");
    partRe.set(key, re);
    const m = part.match(re);
    if (!m) continue;
    const before = m[1];
    if (before && (/\S$/.test(before) && !/\s/.test(part[before.length] ?? "") || STATEMENT.test(before) || before.trim().split(/\s+/).length > 6 || PART_OF_IT.test(`${before.trimEnd()} `))) continue;
    const start = at + part.length - part.trimStart().length;
    const noun = part.length - part.trimEnd().length;
    // Quoted from the thing itself, with "the" or "our" but without "bhai" or "for".
    const lead = m[2].match(/(?:(?:the|our|my|own|all|any|basic|ongoing|regular|monthly|yearly|annual|website|site|app)\s+)*$/i)![0].length;
    const nounAt = at + part.length - noun - m[4].length - m[3].length;
    return { topic, span: { start: Math.max(start, nounAt - lead), end: at + part.length - noun } };
  }
  return null;
}

const JOIN = /\s*,\s*(?:(?:and|or|aur|ya)\s+)?|\s+(?:and|or|aur|ya)\s+|\s*[&/+]\s*/gi;
const AND = /\b(?:and|or|aur|ya)\b|&/i;
function partsOf(text: string, at: number): Array<{ text: string; at: number }> {
  const out: Array<{ text: string; at: number }> = [];
  let from = 0;
  for (const m of text.matchAll(JOIN)) {
    out.push({ text: text.slice(from, m.index), at: at + from });
    from = m.index + m[0].length;
  }
  return [...out, { text: text.slice(from), at: at + from }];
}
/** Every topic of "SEO, hosting and content". Without the "and", only the one next to the verb is sure. */
function listed(text: string, at: number, topics: Topic[], from: "start" | "end"): Named[] {
  const parts = partsOf(text, at);
  if (from === "end") parts.reverse();
  const out: Named[] = [];
  for (const [n, p] of parts.entries()) {
    const hit = named(p.text, p.at, topics, from === "end");
    if (hit) out.push(hit);
    else if (n === 0 && from === "end") break;
    else if (STATEMENT.test(p.text) || p.text.trim().split(/\s+/).length > 4) break;
    if (!AND.test(text)) break;
  }
  return out;
}

/* ---------------------------------------------- the statement ---------------------------------------------- */

const PEOPLE = "(?:team|agency|company|office|staff|developer|dev|designer|writer|editor|photographer|marketer|manager|admin|department|person|guy|expert|consultant|freelancer|partner|colleague|friend|brother|sister|cousin|son|daughter|nephew|niece|husband|wife|it|marketing)";
const WHO = String.raw`(?:we|i|(?:our|my)\s+(?:own\s+)?(?:[\w-]+\s+){0,2}?${PEOPLE})`;
const FUTURE = String.raw`(?:['’]ll|\s+will|\s+shall|(?:['’](?:re|m)|\s+(?:are|am|is))\s+going\s+to)`;
/** Alone, "we do SEO" may be the client's trade. With "ourselves" it is an answer. "We can" is an offer at most. */
const PRESENT = String.raw`(?:['’](?:re|m|d\s+(?:like|prefer)\s+to|d\s+rather)|\s+(?:are|am|is|(?:would\s+(?:like|prefer)|want|prefer|plan)\s+to|would\s+rather))?`;
const HANDLE = "(?:handl(?:e|es|ing)|do|does|doing|manag(?:e|es|ing)|(?:take|takes|taking) care of|look(?:s|ing)? after|arrang(?:e|es|ing)|sort(?:s|ing)?(?: out)?|cover(?:s|ing)?|organi[sz](?:e|es|ing)|run(?:s|ning)?)";
const MAKE = "(?:writ(?:e|es|ing)|creat(?:e|es|ing)|mak(?:e|es|ing)|shoot(?:s|ing)?|tak(?:e|es|ing)|suppl(?:y|ies|ying)|provid(?:e|es|ing)|prepar(?:e|es|ing)|buy(?:s|ing)?|set(?:ting)? up|pay(?:s|ing)? for)";
const SELF = String.raw`(?:ourselves|myself|themselves|on\s+our\s+own|on\s+my\s+own|in-?house|internally|(?:from|on|at)\s+(?:our|my)\s+(?:side|end))`;
const SOON = String.raw`(?:\s+(?:after\s+(?:the\s+)?launch|for\s+now|from\s+then\s+on|once\s+(?:it\s+is|it['’]s)\s+live|separately))?`;
const re = (s: string) => new RegExp(s, "giu");
const END = String.raw`(?=\s*(?:[.,;:!?)\n–—-]|$)|\s+(?:and|but|so|because|as|since|while|after|for|aur|lekin|par)\b)`;

const WE_HANDLE = re(String.raw`\b${WHO}(?:(${FUTURE})|${PRESENT})\s+(?:(?:also|just|simply|personally|then|always|already)\s+)*(${HANDLE}|${MAKE})\s+`);
const WE_KEEP_IT = re(String.raw`\b${WHO}(?:(${FUTURE})|${PRESENT})\s+(?:also\s+)?(host|maintain|look\s+after)(?:\s+(?:it|(?:the|our|this)\s+(?:web ?site|site|app|store|shop|system|portal|platform)))?((?:\s+${SELF})?)${SOON}${END}`);
const LEAVE_TO_US = re(String.raw`\bleave\s+(?:the\s+)?([^.,;:!?\n]{2,50}?)\s+(?:to|with)\s+us\b`);
/** The thing comes first: "SEO is on our side", "hosting will be handled by our IT team", "SEO we'll do ourselves". */
const IS_OURS = re(
  String.raw`(?:(?:\s+(?:is|are|stays?|will\s+be|would\s+be|can\s+be|to\s+be)|\s*[,:–—-])?(?:\s+(?:being\s+)?(?:done|handled|managed|covered|arranged|provided|supplied|written|looked\s+after|taken\s+care\s+of))?\s+(?:(?:on|from|at)\s+(?:our|my)\s+(?:side|end)|by\s+(?:us|me|(?:our|my)\s+(?:own\s+)?(?:[\w-]+\s+){0,2}?${PEOPLE})|in-?house|(?:our|my)\s+(?:own\s+)?(?:responsibility|job|task)|on\s+us)` +
    String.raw`|\s*[,:–—-]?\s+${WHO}(?:${FUTURE}\s+(?:also\s+)?(?:${HANDLE}|${MAKE})(?:\s+(?:it|that|this|them|those))?(?:\s+${SELF})?|${PRESENT}\s+(?:also\s+)?(?:${HANDLE}|${MAKE})(?:\s+(?:it|that|this|them|those))?\s+${SELF}))${SOON}${END}`,
);

const NO_NEED = re(String.raw`(?:\b(?:we|i|it|the\s+\w+)\s+)?\b(?:don['’]?t|do\s+not|doesn['’]?t|does\s+not|won['’]?t|will\s+not)\s+(?:really\s+|actually\s+|even\s+)?(?:need|require|want)\s+|\bno\s+need\s+(?:for|of)\s+`);
const NONE_NEEDED = re(String.raw`\bno\s+([^.;:!?\n]{2,60}?)\s+(?:(?:is|are|will\s+be)\s+)?(?:needed|required|necessary)\b`);
/** "No hosting" can mean that they have none yet. "No SEO" cannot. */
const NONE = re(String.raw`(?<=^|[.,;:!\n(]\s*|\b(?:and|also)\s+)no\s+((?:ongoing\s+|monthly\s+)?(?:seo|maintenance|support))(?=\s*(?:[.,;!\n)]|$)|\s+(?:and|or)\b)`);
const NOT_NEEDED = re(String.raw`(?:\s+(?:is|are|will\s+be))?(?:(?:\s+|\s*[:–—-]\s*)not|n['’]t)\s+(?:really\s+|actually\s+)?(?:needed|required|necessary|part\s+of\s+(?:this|the)\s+(?:project|job|work))\b|\s+(?:is|are)\s+out\s+of\s+scope\b`);
const NAHI_KARNA = re(String.raw`\s+(?:nahi+n?|nhi|nai)\s+(?:karn[ai]|karwan[ai]|karan[ai]|karvan[ai])(?:\s+(?:hai|hain))?(?![\p{L}])|\s+mat\s+(?:karn[ai]|karo|karwana)(?![\p{L}])`);

/* Hinglish: "SEO hum khud karenge", "hum hosting khud manage kar lenge", "content hamari taraf se". */
const HUM = String.raw`(?:(?:hum|ham)(?:\s+log)?|main|mai|(?:hum|ham)a?ar[ia]\s+(?:[\w-]+\s+)?${PEOPLE})`;
const KHUD = String.raw`(?:khud(?:\s+(?:hi|se))?|apne\s+aap|apni\s+(?:side|taraf)\s+se)`;
const LENGE = "(?:lenge|lunga|lungi|loonga|loongi|denge|dunga|dungi)";
const WILL_DO = String.raw`(?:(?:(?:manage|handle|arrange|maintain|update|write|provide|host)\s+)?(?:kar(?:enge|unga|ungi|oonga|oongi|te\s+hain?)|kar\s+${LENGE}|kar\s+rahe\s+hain?)|dekh(?:enge|unga|ungi|\s+${LENGE})|sa(?:m|n)bha?a?l(?:enge|unga|ungi|\s+${LENGE}))`;
/** "hamari team dekh legi": one team, one brother. */
const TEAM_WILL = String.raw`(?:hum|ham)a?ar[ia]\s+(?:[\w-]+\s+)?${PEOPLE}\s+(?:khud\s+)?(?:(?:manage|handle|arrange|maintain)\s+)?(?:(?:kar|dekh|sambha?a?l|likh|bana)\s+(?:lega|legi|dega|degi)|karega|karegi|dekhega|dekhegi|sambha?a?legi|sambha?a?lega|likhega|likhegi)`;
const WILL_GIVE = String.raw`(?:likh(?:enge|unga|ungi|\s+${LENGE})|bana(?:enge|yenge|unga|ungi|\s+${LENGE})|(?:de\s+)?(?:denge|dunga|dungi)|(?:le\s+)?(?:lenge|lunga|lungi)|bhej(?:enge|unga|ungi|\s+${LENGE})|khar(?:i|ee)d(?:enge|unga|ungi|\s+${LENGE})|(?:khich|kheech)\s+${LENGE}|rakh(?:enge|\s+${LENGE})|daa?l(?:enge|\s+${LENGE}))`;
const HUM_KHUD = re(
  String.raw`\s+(?:(?:to|toh|bhi|ka\s+kaam)\s+)?(?:${TEAM_WILL}|${HUM}\s+${KHUD}\s+(?:${WILL_DO}|${WILL_GIVE})|${KHUD}\s+(?:${HUM}\s+)?(?:${WILL_DO}|${WILL_GIVE})|${HUM}\s+${WILL_DO}|(?:hum|ham)a?ar[ie]\s+(?:(?:taraf|side|end)\s+se|(?:zimme|jimme|zimmedari|jimmedari|responsibility))(?:\s+(?:hoga|hogi|rahega|rahegi|hai|ho\s+jayega))?)(?![\p{L}])`,
);
const HUM_X_KHUD = re(String.raw`(?<![\p{L}])${HUM}\s+(?:${KHUD}\s+)?((?:(?!khud\b)[\p{L}&,/-]+\s+){1,7}?)(?:${KHUD}\s+)?(?:${WILL_DO}|${WILL_GIVE})(?![\p{L}])`);

/** Tied to a condition or still being decided. */
const OPEN = /\b(?:if|unless|until|till|whether|depends?|depending|agar|not sure|either|or (?:can|should|could|would|will|do) (?:you|we)|ya (?:aap|fir|phir))\b/i;
const POLITE_IF = /\b(?:let (?:me|us) know|tell (?:me|us)|ask|bata(?:o|na|iye)?) if\b/gi;
const BUT_HELP = /^[^.!?\n]*\b(?:but|lekin|par)\b[^.!?\n]*\b(?:you (?:can|could|may|should|do|handle|manage) (?:it|that|this)|help|can['’]?t|cannot|no time|advice|guidance|guide|madad)\b/i;
const DOUBT_BEFORE = /\b(?:don['’]?t|do not|not|never) (?:think|believe|want|expect|sure)\b[^,.;!?\n]*$|\b(?:kya|should|can|could|would|do)\s*$/i;

/** Said plainly, as a fact: not a question, a hedge or a condition. */
function isPlain(text: string, span: Span): boolean {
  const s = sentenceAround(text, span.start);
  const sentence = text.slice(s.start, Math.max(s.end, span.end));
  if (/\?\s*$/.test(text.slice(s.start, s.end)) || OPEN.test(sentence.replace(POLITE_IF, "")) || /\b(?:yet|until|till|initially)\b/i.test(text.slice(span.end, span.end + 12))) return false;
  return !isHedged(text, span) && !DOUBT_BEFORE.test(text.slice(s.start, span.start)) && !BUT_HELP.test(text.slice(span.end));
}

export interface Owned {
  topic: string;
  name: string;
  by: OwnedBy;
  quote: string;
  span: Span;
}

const clauseFrom = (text: string, at: number) => text.slice(at).match(/^[^.;:!?\n]*/)![0].split(/\s+(?:but|because|since|though|although|while|except|just|only|so|as (?=we|it|the|i)|lekin|kyunki)\b/i)[0];
const clauseBefore = (text: string, at: number) => text.slice(0, at).match(/[^.;:!?\n]*$/)![0];

/** Every topic the text says is the client's own, or not needed. */
export function findOwned(text: string, type: ProjectType): Owned[] {
  const topics = topicsFor(type);
  const out: Owned[] = [];
  const add = (hits: Named[], by: OwnedBy, start: number, end: number) => {
    const span = { start, end: start + text.slice(start, end).trimEnd().length };
    if (hits.length === 0 || !isPlain(text, span)) return;
    for (const { topic } of hits) {
      if (topic.only && topic.only !== by) continue;
      if (out.some((o) => o.topic === topic.key && o.span.start < span.end && span.start < o.span.end)) continue;
      out.push({ topic: topic.key, name: topic.name, by, quote: text.slice(span.start, span.end), span });
    }
  };
  /** The thing follows the verb: the quote runs from the verb to the last thing named. */
  const after = (by: OwnedBy, start: number, at: number, object: string, end?: number) => {
    const hits = listed(object, at, topics, "start");
    if (hits.length > 0) add(hits, by, start, end ?? Math.max(...hits.map((h) => h.span.end)));
  };
  /** The thing comes first: the quote starts at the first thing named. */
  const before = (by: OwnedBy, at: number, end: number) => {
    const clause = clauseBefore(text, at);
    const hits = listed(clause, at - clause.length, topics, "end");
    if (hits.length > 0) add(hits, by, Math.min(...hits.map((h) => h.span.start)), end);
  };

  for (const m of text.matchAll(WE_HANDLE)) {
    const at = m.index + m[0].length;
    const clause = clauseFrom(text, at);
    const self = clause.match(new RegExp(String.raw`\s+${SELF}${SOON}(?![\w-])`, "i"));
    // "We want to manage the content ourselves" asks for a way to edit the site.
    if (!m[1] && /^(?:manag|updat)/i.test(m[2]) && /\b(?:want|like|prefer|plan)\b/i.test(m[0]) && /\b(?:content|text|photos?|images?)\b/i.test(clause)) continue;
    if (self) after("client", m.index, at, clause.slice(0, self.index), at + self.index! + self[0].length);
    else if (m[1] && new RegExp(`^${HANDLE}$`, "i").test(m[2])) after("client", m.index, at, clause);
    else if (/^(?:our|my) own\s/i.test(clause)) after("client", m.index, at, clause);
  }
  for (const m of text.matchAll(WE_KEEP_IT)) {
    const topic = topics.find((t) => t.key === (/^host$/i.test(m[2]) ? "hosting" : "maintenance"));
    if (topic && (m[1] || m[3])) add([{ topic, span: { start: m.index, end: m.index } }], "client", m.index, m.index + m[0].length);
  }
  for (const m of text.matchAll(LEAVE_TO_US)) after("client", m.index, m.index + m[0].indexOf(m[1]), m[1], m.index + m[0].length);
  for (const m of text.matchAll(HUM_X_KHUD)) {
    const object = m[1].replace(new RegExp(String.raw`\s*${KHUD}\s*$`, "i"), "");
    const firm = new RegExp(KHUD, "i").test(m[0]) || new RegExp(`${WILL_DO}$`, "iu").test(m[0]);
    if (firm) after("client", m.index, m.index + m[0].indexOf(m[1]), object.trimEnd(), m.index + m[0].length);
  }
  for (const m of text.matchAll(IS_OURS)) before("client", m.index, m.index + m[0].length);
  for (const m of text.matchAll(HUM_KHUD)) before("client", m.index, m.index + m[0].length);

  for (const m of text.matchAll(NO_NEED)) after("not_needed", m.index, m.index + m[0].length, clauseFrom(text, m.index + m[0].length));
  for (const m of text.matchAll(NONE_NEEDED)) after("not_needed", m.index, m.index + m[0].indexOf(m[1], 2), m[1], m.index + m[0].length);
  for (const m of text.matchAll(NONE)) after("not_needed", m.index, m.index + m[0].length - m[1].length, m[1]);
  for (const m of text.matchAll(NOT_NEEDED)) before("not_needed", m.index, m.index + m[0].length);
  for (const m of text.matchAll(NAHI_KARNA)) before("not_needed", m.index, m.index + m[0].length);
  for (const r of hinglishRemovals(text)) {
    const words = text.slice(r.span.start, r.span.end);
    if (/,/.test(words) && !AND.test(words)) continue;
    const hit = named(r.target, r.span.start, topics, true);
    if (hit) add([hit], "not_needed", hit.span.start, r.span.end);
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}

/** "Please set up the hosting": the client wants it done, whatever else is said about it. */
const ASK = /\b(?:need|needs|want|wants|include|includes|including|please|pls|add|set ?up|basic|should|must|you|your|with|help|chahiy?e|chaiy?e|chahie|aap|aapko|kar do|kar dena|kar dijiye|karwa do|karwana hai|karna hai|karoge|karna)\b/i;
const NAMED_AT_ALL = String.raw`(?=\s*(?:[.,;:!?)\n]|$)|\s+(?:and|or|aur|ya|is|are|for|from|by|too|also|as well|please|setup|set ?up|work|services?|package|writing|after|bhi|ka|ki|ke|chahiy?e|chaiy?e|kar|karna|karwa|karwana|aap|you|we)\b)`;

function asksFor(text: string, topic: Topic, owned: Owned[]): boolean {
  return [...text.matchAll(re(String.raw`(?<![\p{L}\p{N}-])(?:${topic.noun})${NAMED_AT_ALL}`))].some((m) => {
    if (owned.some((o) => m.index >= o.span.start && m.index < o.span.end)) return false;
    const s = sentenceAround(text, m.index);
    // What is said in the statement itself ("we need no SEO") is not a second wish.
    const rest = [...text.slice(s.start, s.end)].map((c, n) => (owned.some((o) => s.start + n >= o.span.start && s.start + n < o.span.end) ? " " : c)).join("");
    return ASK.test(rest);
  });
}

/** One text the client wrote: the request, one message of a conversation, or one reply. In order. */
export interface Said {
  text: string;
  /** Where it starts in the text its quotes point into. */
  at: number;
  origin: "request" | "reply";
}

/** What holds in the end: the latest statement about each topic, unless the client asks for it then or later. */
function settledByClient(said: Said[], type: ProjectType): Array<Owned & { origin: Said["origin"] }> {
  const read = said.map((s) => ({ ...s, owned: findOwned(s.text, type) }));
  return topicsFor(type).flatMap((topic) => {
    const last = read.findLastIndex((s) => s.owned.some((o) => o.topic === topic.key));
    if (last === -1 || read.slice(last).some((s) => asksFor(s.text, topic, s.owned.filter((o) => o.topic === topic.key)))) return [];
    const { owned, at, origin } = read[last];
    const o = owned.findLast((x) => x.topic === topic.key)!;
    return [{ ...o, span: { start: o.span.start + at, end: o.span.end + at }, origin }];
  });
}

/** Does a question or a point name this topic? */
const mentions = (key: string, s: string) => new RegExp(String.raw`(?<![\p{L}\p{N}-])(?:${TOPICS.find((t) => t.key === key)!.noun})(?![\p{L}\p{N}-])`, "iu").test(s);

/**
 * Put what the client settled this way into the review, whoever read the text first. It takes the place of
 * every open point about the topic, and of a point that quotes the same words.
 */
export function withClientOwned(items: ReviewItem[], said: Said[], type: ProjectType): ReviewItem[] {
  const settled = settledByClient(said, type).map((o) => ({ ...o, field: ownedField(o.topic, type) }));
  if (settled.length === 0) return items;
  const same = (i: ReviewItem, o: (typeof settled)[number]) => (i.origin ?? "request") === o.origin && Boolean(i.span && i.span.start < o.span.end && o.span.start < i.span.end);
  const kept = items.filter(
    (i) =>
      !settled.some((o) => {
        if (o.field && i.checklistField === o.field) return i.label !== "confirmed" || same(i, o);
        // The same words read as another topic: "Google" in "we'll handle Google ranking ourselves".
        return same(i, o) && (i.id.startsWith("r-field-") || (!i.checklistField && !i.feature && mentions(o.topic, i.text)));
      }),
  );
  return [
    ...kept,
    ...settled.map((o): ReviewItem => {
      const topic = TOPICS.find((t) => t.key === o.topic)!;
      return {
        id: `r-owned-${o.topic}`,
        category: findField(type, o.field)?.category ?? topic.category,
        label: "confirmed",
        text: `${o.name}: ${OWNED_TEXT[o.by]}`,
        quote: o.quote,
        span: o.span,
        source: "rules",
        ...(o.origin === "reply" ? { origin: "reply" as const } : {}),
        checklistField: o.field,
        owned: { topic: o.topic, by: o.by },
      };
    }),
  ];
}

/** Points that still stand as the client put them: not relabelled or reworded by the user. */
export const ownedPoints = (items: ReviewItem[]) => items.filter((i) => i.owned && i.label === "confirmed" && (i.changedFrom?.text ?? i.text) === i.text);
export const ownedReplaces = (key: string) => TOPICS.find((t) => t.key === key)?.replaces ?? [];
/** "Will you need hosting?" when the hosting is theirs. */
export const asksForOwned = (question: string, items: ReviewItem[]) => ownedPoints(items).some((i) => mentions(i.owned!.topic, question));

/* ------------------------------------------- a topic that is only named ------------------------------------------- */

/** What may stand around the name without saying more about it: "we also need basic SEO setup", "hosting bhi chahiye". */
const AROUND = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:${LEAD}|${TAIL}|we|i|it|and|or|plus|with|in|please|pls|need|needs|want|wants|would like|include|includes|including|add|should have|must have|services?|packages?|basics?|friendly|optimi[sz](?:ed|ation)|aur|ek|chahiy?e|chaiy?e|hai|hoga|hogi|hona|kar do|kar dena|dena|do)(?![\p{L}\p{N}])`,
  "giu",
);
/** "SEO", "Also SEO", "hosting bhi": the name of the topic, and nothing a price could be based on. */
function onlyNamed(quote: string, topic: Topic): boolean {
  const name = new RegExp(String.raw`(?<![\p{L}\p{N}-])(?:${topic.noun})(?![\p{L}\p{N}-])`, "giu");
  const parts = partsOf(quote, 0).filter((p) => p.text.search(name) !== -1);
  return parts.length > 0 && parts.every((p) => !/[\p{L}\p{N}]/u.test(p.text.replace(name, " ").replace(AROUND, " ")));
}

/** The label the Quick check gives to a word that only touches a topic. */
export const ONLY_NAMED = "Mentioned, but not spelled out clearly enough to price";

/**
 * An AI tends to call "Also SEO and hosting" Confirmed. It says that the client thought of it, not how much
 * they want or who does it, so it is Unclear, like in the Quick check. `answered` says whether the rules
 * find an answer to the topic in the same text; then the AI's label stands.
 */
export function withNamedOnly(items: ReviewItem[], type: ProjectType, answered: (field: string, i: ReviewItem) => boolean): ReviewItem[] {
  const topics = topicsFor(type);
  return items.map((i) => {
    if (i.source !== "model" || i.label !== "confirmed" || i.feature || !i.quote) return i;
    // Without a topic of the checklist, only what is never a thing to deliver: "logo design" may well be one.
    const topic = topics.find((t) => {
      const field = topicField(t, type);
      return field !== undefined && (i.checklistField ? i.checklistField === field : Boolean(t.always) && i.category === t.category) && onlyNamed(i.quote!, t);
    });
    const field = topic && topicField(topic, type)!;
    return field && !answered(field, i) ? { ...i, label: "unclear", reason: ONLY_NAMED, checklistField: field } : i;
  });
}
