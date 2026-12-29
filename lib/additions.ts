import { isHedged } from "./features";
import type { Span } from "./types";

/**
 * Additions asked for as a question or a request: "Could we also add online cake ordering?".
 * The feature rules know named parts ("newsletter") and things people do ("order cakes"); after an
 * agreement clients ask for things by any name, so here the way of asking is what counts.
 */
export interface AdditionHit {
  quote: string;
  span: Span;
  hedged: boolean;
}

const WE = "(?:we|i|you|u|they|it)";
const SOFT = String.raw`(?:(?:also|please|pls|plz|maybe|perhaps|possibly|just|then|still|really)\s+)*`;
const PUT = "(?:add|include|put in|build in|throw in|squeeze in|fit in|have)";
const WOULD = String.raw`(?:['’]?d|\s+would)`;

/** `asks` can only be about the product. After the others a call, an invoice or an answer is as likely. */
const LEADS: Array<{ re: RegExp; loose?: boolean }> = [
  { re: new RegExp(String.raw`\b(?:can|could|may|shall|should|would)\s+${WE}\s+${SOFT}(?:be able to\s+)?(?:add|include|put in|build in|throw in|squeeze in|fit in)\s+`, "gi") },
  { re: new RegExp(String.raw`\b${WE}\s+(?:can|could|should|must)\s+${SOFT}(?:add|include)\s+`, "gi") },
  { re: new RegExp(String.raw`\bpossible\s+to\s+${SOFT}${PUT}\s+`, "gi") },
  { re: new RegExp(String.raw`(?:^|[.;:!?\n,]\s*|\b(?:and|so|also|please|pls|then)\s+)${SOFT}add\s+`, "gi") },
  { re: new RegExp(String.raw`\b(?:we|i)${WOULD}\s+${SOFT}(?:like|love|want)\s+(?:to\s+${SOFT}${PUT}\s+)`, "gi") },
  { re: new RegExp(String.raw`\b(?:we|i)${WOULD}\s+${SOFT}(?:like|love|want)\s+`, "gi"), loose: true },
  { re: new RegExp(String.raw`\b(?:can|could|may)\s+(?:we|i)\s+${SOFT}(?:have|get)\s+`, "gi"), loose: true },
  { re: new RegExp(String.raw`\b(?:one|1)\s+(?:more|other|last)\s+thing\s*[,:–—-]*\s*(?:(?:we|i)(?:${WOULD})?\s+${SOFT}(?:need|want|like)\s+)?`, "gi"), loose: true },
  { re: new RegExp(String.raw`\b(?:we|i)\s+(?:also|now)\s+(?:need|want)\s+`, "gi"), loose: true },
  { re: /\bask(?:s|ed|ing)?\s+for\s+(?=an?\s)/gi, loose: true },
  // "Parents need a way to report absences": the action is the addition.
  { re: /\b(?:need|want|like|have|add|include|there be)\s+(?:a|an|the|some)\s+(?:\w+\s+)?(?:way|option|ability|possibility|chance)\s+(?:for\s+(?:\w+\s+){1,3}?)?to\s+(?!(?:speed|reduce|cut|save|finish|meet|pay you|do|make|lower|keep|get|decide|think|talk|speak|see how)\b)/gi },
  { re: /\b(?:what|how)\s+about\s+(?:adding\s+)?/gi, loose: true },
];

/** Requests about the work, the paperwork or the people, not about what is built. */
const NOT_PRODUCT =
  /(?:^|\s)(?:invoices?|receipts?|contract|quote|quotation|estimate|proposal|brief|calls?|meeting|group|thread|cc|updates?|reply|answers?|discount|refund|extension|help|time|days?|weeks?|months?|space|spacing|padding|margins?|contrast|fonts?|colou?rs?|mock-?ups?|drafts?|versions?|logos?|photos?|pictures?|text|wording|numbers?|address|details|info|information|copy|look|bit|ideas?|questions?|person|colleague|chat|thank\w*)$|^(?:anything|something|everything|nothing|more|same|bit|thank\w*)\b/i;
/** "A slightly warmer green": a wish about the look. "On a call": not a thing. */
const NOT_A_THING = /^(?:on|in|at|to|up|back|by|with|about|into|out|off|over|but|not)\b|\b(?:slightly|bigger|smaller|larger|warmer|darker|lighter|brighter|bolder|cleaner|simpler|quicker|sooner|cheaper|longer|shorter|nicer)\b/i;
/** "photo of the team" is about a photo, "photo slideshow" about a slideshow. */
const headOf = (name: string) => name.split(/\s+(?:of|by|around)\s+/i)[0];
const DESTINATION = /^[^.;!?\n]*?\b(?:to|in|into|on)\s+(?:the|our|this|your|my)\s+(?:\w+\s+)?(?:invoice|contract|chat|group|thread|email|call|meeting|calendar|mock-?up|draft|brief|quote)\b/i;
/** Read by the page and platform rules. */
const OTHER_RULE = /\b(?:(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|more|extra|few)\s+(?:\w+\s+)?pages?|ios|iphones?|ipads?|android)\b/i;
const PERSONAL = /^(?:me|us|him|her|them|you|it|that|this|these|those|to|if|when|how|what|whether|my\s+\w+$)\b/i;

const DETERMINERS = /^(?:(?:also|maybe|perhaps|possibly|please|just|a|an|the|some|another|one more|an? extra|extra|new|our|any|kind of|sort of)\s+)+/i;
/** Where the name of the thing ends. "by SMS" and "of our branches" belong to it. */
const END =
  /\s+(?:for|when|where|while|if|so|because|since|as|on|in|into|at|to|with|within|from|that|which|who|we|i|you|too|also|please|pls|plz|instead|now|later|before|after|but|is|are|tomorrow|today|tonight|soon|again|next (?:week|month)|this (?:week|month)|by(?!\s+(?:sms|text|email|e-mail|phone|whatsapp|post|card|upi)\b))\b/i;
/** "a page for private dining": the word alone says nothing, so what follows is part of the name. */
const VAGUE_PART = /^(?:page|section|option|feature|button|form|part|area|tab|link|place|way|thing|function|field|list)$/i;
/** After "and": the start of another sentence or instruction, not a second thing to add. */
const NEW_CLAUSE = /^(?:but|not|so|or|if|when|though|unless|which|that|because|thanks|thank|we|i|you|he|she|it|they|there|our \w+ (?:is|are)|can|could|would|will|let|make|move|change|update|send|remove|drop|fix|keep|use|show|get|have|do|don['’]?t|also (?:we|can|could)|then)\b|\b(?:is|are|was|were|will|would|has|have)\b/i;

/** "customers to upload a photo", "parents need": someone who does something, which the feature rules read. */
const SOMEONE_DOES = /^(?:(?:the|our|all|some)\s+)?\w+\s+(?:to|can|could|should|must|needs?|wants?)\s/i;
/** "fees online pay karne ka option bhi chahiye", "blog bhi add kar do". */
const HINGLISH = /(?:^|[.,;:!?\n])\s*((?:(?:bhai|bhaiya|yaar|haan|ok|okay|achha|accha|sir|madam|ji|aur|ab|ek|please|haan|cheez|hume|humko|hamein|mujhe|(?:app|website|site) (?:me|mein|pe|par))\s+)*)([^.,;:!?\n]{3,60}?)\s+bhi\s+(?:chahiye|add|daal|dal|laga|lagao|rakh|hona|kar|banao|(bana|banwa|de)(?=\s+(?:do|dena|dijiye)\b))\b/gi;
/** "logo bhi bana do": a logo, a version in another language or an app to make is new work. */
const TO_MAKE = /^(?:logos?|(?:hindi|english|marathi|tamil|telugu|bengali|gujarati|punjabi|kannada|urdu)\s+version|(?:mobile |android |ios )?app|website)$/i;

/** The name of the thing asked for at the start of `rest`, without "a" or "for the footer". */
function nameAt(rest: string): { from: number; to: number } | null {
  const lead = rest.match(DETERMINERS)?.[0].length ?? 0;
  const body = rest.slice(lead);
  let end = body.search(END);
  if (end === -1) end = body.length;
  if (VAGUE_PART.test(body.slice(0, end).trim())) end = body.match(/^\S+(?:\s+\S+){1,4}/)?.[0].length ?? body.length;
  const name = body.slice(0, end).trimEnd();
  const count = name.split(/\s+/).filter(Boolean).length;
  return /\p{L}{3}/u.test(name) && count <= 6 ? { from: lead, to: lead + name.length } : null;
}

export function extractAdditions(text: string): AdditionHit[] {
  const hits: AdditionHit[] = [];
  for (const { re, loose } of LEADS)
    for (const m of text.matchAll(re)) {
      const start = m.index + m[0].length;
      const clause = text.slice(start).match(/^[^.;:!?\n]{3,160}/)?.[0];
      const before = text.slice(Math.max(0, m.index - 24), start);
      if (!clause || /\b(?:don['’]?t|do not|not|never|no need to)\s+(?:\w+\s+)?$/i.test(before.slice(0, 24 + m[0].search(/\S/) + 1)) || DESTINATION.test(clause)) continue;
      let at = start;
      clause.split(/(,\s*(?:and\s+)?(?:also\s+)?|\s+(?:and|plus|&)\s+(?:also\s+)?)/i).every((part, n) => {
        const from = at;
        at += part.length;
        if (n % 2) return true;
        // The rest of the sentence is about something else.
        if (n > 0 && NEW_CLAUSE.test(part.trim())) return false;
        const known = /^(?:the|our|your|my|this|that)\s/i.test(part);
        const name = nameAt(part);
        if (!name || PERSONAL.test(part) || SOMEONE_DOES.test(part) || (loose && known)) return n > 0;
        const quote = part.slice(name.from, name.to);
        const person = /^\p{Lu}\p{Ll}+$/u.test(quote) && !loose && /^\s+(?:to|on|in)\b/i.test(part.slice(name.to));
        if (person || NOT_PRODUCT.test(headOf(quote)) || OTHER_RULE.test(part) || NOT_A_THING.test(quote) || /\d{3}/.test(quote)) return true;
        const span = { start: from + name.from, end: from + name.to };
        if (!hits.some((h) => h.span.start < span.end && span.start < h.span.end)) hits.push({ quote, span, hedged: isHedged(text, span) });
        return true;
      });
    }
  for (const m of text.matchAll(HINGLISH)) {
    const start = m.index + m[0].indexOf(m[2], m[0].indexOf(m[1]) + m[1].length);
    const quote = m[2].replace(/\s+(?:ka|ki)\s+(?:option|feature|facility)$/i, "");
    const span = { start, end: start + quote.length };
    const makes = TO_MAKE.test(quote) && (Boolean(m[3]) || /version$/i.test(quote));
    // "invoice bhi de do", "photos bhi bana do" are about the work.
    if (makes || !NOT_PRODUCT.test(quote)) hits.push({ quote, span, hedged: isHedged(text, span) });
  }
  return hits.sort((a, b) => a.span.start - b.span.start);
}
