import { isHedged, sentenceAround } from "./features";
import type { Span } from "./types";

/**
 * What counts as an answer to a checklist topic, as opposed to a word that merely touches it.
 *
 * "photos" touches the topic of who supplies content. "We will supply all text and photos" answers it.
 * Budget, dates, features, platforms and pages have parsers of their own.
 */
export interface Evidence {
  quote: string;
  span: Span;
  hedged: boolean;
}

/** The rest of the clause, at most n characters. The point in "£3.95" does not end it. */
const rest = (n: number) => String.raw`(?:[^.;!?\n]|\.(?=\d)){0,${n}}`;
const WE = String.raw`(?:we|i|he|she|they|(?:our|my|the|a) (?:[\w'’]+ ){1,3})`;
const NUMBER = String.raw`(?:\d+|one|two|three|four|five|six|ten|twelve)`;
const MATERIAL = String.raw`(?:texts?|copy|content|photos?|photographs?|photography|images?|pictures?|menus?|artwork|wording)`;
const HINGLISH_WHO = String.raw`(?:sab |saare )?(?:hum|main|mai|aap|aapko)(?: log)? (?:khud )?(?:bhej |de |bana |likh )?(?:denge|dunga|dungi|doonga|bhejenge|bhejunga|likhenge|likhunga|likhoge|likhna|dena|banaoge)`;
const re = (s: string, flags = "gi") => new RegExp(s, flags);
/** Counted, but not for sale. */
const NOT_GOODS = "days?|weeks?|months?|years?|hours?|minutes?|km|kms|miles?|pages?|people|customers?|users?|members?|orders?|stores?|shops?|branches|locations?|staff|employees|followers?|percent|times?|sizes?|colou?rs?|lakhs?|crores?|pounds|dollars|rupees";

const TOOLS =
  "stripe|paypal|razorpay|paytm|calendly|opentable|mailchimp|hubspot|salesforce|zoho|xero|quickbooks|tally|zapier|slack|trello|asana|airtable|notion|klaviyo|brevo|shiprocket|eventbrite|acuity|zoom|whatsapp business|google (?:calendar|sheets|workspace|analytics|drive|classroom)|outlook(?: calendars?)?|gmail|microsoft teams|woocommerce|existing shopify";
const DESIGN_ITEM =
  String.raw`(?:(?:a|an|the|new|full|illustrated|interior|social media|instagram|facebook|room|front|back|email|product|${NUMBER}) )*(?:logos?|colou?r palettes?|palettes?|packaging(?: design)?(?: for [\w ]{1,20}?(?:sizes|products|items))?|labels?|hang ?tags?|(?:business|visiting) cards?|letterheads?|stationery|signage|menus?|flyers?|brochures?|posters?|banners?|templates?|key cards?|icons?|illustrations?|(?:book |front )?covers?|brand (?:guide|book|guidelines)|style guide|typography|uniforms?|stickers?|t-?shirts?)`;
const CONTENT_PIECE = String.raw`(?:blog posts?|posts?|articles?|reels?|newsletters?|captions?|(?:video )?scripts?|case stud(?:y|ies)|product descriptions?|web pages?|emails?|e-?books?|white ?papers?|press releases?)`;

const PAY = "(?:upi|cod|cash on delivery|cash|(?:credit |debit )?cards?|net ?banking|emi|razorpay|stripe|paypal|paytm|phonepe|payu|cashfree|klarna|apple pay|google pay|gpay|bank transfer)";

const ANSWERS: Record<string, RegExp[]> = {
  purpose: [re(String.raw`\b(?:so that|in order to)\s${rest(110)}`), re(String.raw`\b(?:the|our|my) (?:main )?(?:goal|aim|purpose|objective)s? (?:is|are|of)\b${rest(110)}`)],
  content_owner: [
    re(String.raw`\b${WE}\s?(?:['’]ll|will|can|would)?\s?(?:also )?(?:provide|supply|send|write|give|share|bring)s?\b${rest(40)}?\b${MATERIAL}\b(?:\s(?:and|&)\s(?:the |our |all )?(?:[\w-]+ )?${MATERIAL}\b)?`),
    re(String.raw`\b(?:all |the )?${MATERIAL}(?:,? (?:and|&) (?:the |our )?${MATERIAL})? (?:will come from us|(?:is|are) (?:all )?ready|will be (?:provided|supplied) by us)`),
    re(String.raw`\b(?:you|your team) (?:will |should |must )?(?:write|provide|supply|create|source) (?:all |the |our )*${MATERIAL}\b(?: (?:and|&) (?:the )?${MATERIAL})?`),
    // "photos hum denge, content aap likhna"
    re(String.raw`\b${MATERIAL}(?: (?:aur|and|&) ${MATERIAL})? ${HINGLISH_WHO}\b(?:,? (?:aur )?${MATERIAL} ${HINGLISH_WHO}\b)?`),
  ],
  cms: [
    re(String.raw`\b(?:wordpress|webflow|squarespace|wix|shopify|drupal|joomla|ghost|contentful|sanity)\b`),
    re(String.raw`\b(?:able to|so ${WE}\s?can|(?:we|staff|team) (?:can|must|need to|want to)) (?:easily )?(?:edit|update|change|add|manage)\b${rest(60)}?\b(?:ourselves|themselves|without help|in-?house|every season|on our own|himself|herself)\b`),
    re(String.raw`\bthat (?:we|they) can (?:edit|update|change) ourselves\b${rest(20)}`),
  ],
  hosting_domain: [
    re(String.raw`\b(?:already )?(?:have|own|bought) (?:both )?(?:the |a |our )?(?:domain(?: name)? and (?:the )?hosting|hosting and (?:the |a )?domain)\b(?: (?:with|at|from) \w+)?`),
    re(String.raw`\b(?:hosting|the hosting) and (?:the )?domain\b`),
    re(String.raw`\b(?:hosting (?:must|should|has to|needs to) be|(?:hosted?|hosting) (?:on|at|with|in))\s(?:the )?(?<name>[a-z][\w.]+)`),
  ],
  hosting: [re(String.raw`\b(?:hosted?|hosting|run|runs|deployed?) (?:must be |should be |it )?(?:on|at|with|in)\s(?:the |our )?(?:own servers?|aws|azure|google cloud|gcp|vercel|heroku|digital ?ocean)\b`)],
  integrations: [
    re(String.raw`\b(?:${TOOLS})\b`),
    re(String.raw`\b(?:connect|sync|integrat\w+|works?|link) (?:it )?(?:with|to) (?:our |the |my )?(?:existing )?(?<name>[a-z]\w+)`),
  ],
  seo: [re(String.raw`\b(?:target|rank for|optimi[sz]ed? for)\b${rest(30)}?\bkeywords?\b(?: ${WE}\s?(?:send|provide|give))?`), re(String.raw`\b(?:rank|show up|appear|be found)\b${rest(20)}?\b(?:on|in) google\b${rest(30)}`)],
  brand_refs: [
    re(String.raw`\b(?:already )?(?:have|has|got) (?:our |a |the |an? existing )?(?:own |new )?(?:logo|brand(?:ing)?(?: guide\w*)?|figma files?|style guide|brand book|designs?)\b(?:(?:,| and) (?:the |our )?(?:brand )?(?:colou?rs?|fonts?|logo|guidelines?))*(?: ready)?`),
    re(String.raw`\b(?:logo|figma files?|designs?|brand(?:ing)?|colou?rs?)(?: and (?:the |our )?(?:brand )?(?:logo|colou?rs?|fonts?))? (?:is|are) (?:all |already )?(?:ready|done)\b`),
    re(String.raw`\b(?:logo|brand(?:ing)?)(?: (?:aur|and) (?:logo|brand(?:ing)?|colou?rs?|fonts?))? (?:already |pehle se )?(?:hai (?:mere|humare|hamare) (?:paas|pass)|(?:mere|humare|hamare) (?:paas|pass) hai|bhej (?:denge|dunga|dungi))\b`),
  ],
  acceptance: [re(String.raw`\b(?:${WE}\s?(?:['’]ll |will )?(?:check|test|approve|review)s?\b${rest(70)}?\b)?(?:signs?|will sign|to sign|sign) ?-?off\b${rest(40)}`), re(String.raw`\b(?:done|finished|complete|accepted) (?:when|once|if)\b${rest(80)}`)],
  maintenance: [re(String.raw`\b(?:look after|maintain|support) (?:it|the (?:site|app|website|system))\b${rest(20)}?\b(?:after|until|every|for)\b${rest(40)}`), re(String.raw`\b(?:monthly|yearly|ongoing) (?:support|maintenance)(?: (?:plan|contract|retainer))?\b`)],
  accounts: [re(String.raw`\bno (?:log-?in|sign-?up|accounts?|registration)s?\b(?: (?:is |are )?(?:needed|required|necessary))?`), re(String.raw`\b(?:log-?in|sign-?in) (?:is |should be |must be )?(?:with|by|via|through|using)\s${rest(40)}`)],
  admin: [re(String.raw`\b(?:our|the|my) (?:[\w'’]+ ){1,3}(?:will|can|must|needs? to) (?:be able to )?(?:update|manage|add|edit)\b${rest(50)}`)],
  products: [
    re(String.raw`\b(?:(?:around|about|roughly|approx(?:imately)?|nearly|almost|over|upto|up to) )?\d[\d,]*\+? (?:[\w-]+ ){0,2}(?:products?|items?|designs?|styles?|skus?|pieces|variants?)\b(?:(?:,| in| with| each in| hain,?)${rest(50)}?\b(?:sizes?|colou?rs?|variants?|options?)\b(?: options?)?)?(?: (?:and|&) \d+ (?:sizes?|colou?rs?))?`),
    // "We have 18 coffees", "- 18 coffees, in 250 g and 1 kg bags": what they sell has its own name.
    re(String.raw`(?:(?<=\b(?:have|sell|selling|got)\s)|(?<=^\s*[-*•]\s)|\b(?:around|about|roughly|nearly|almost|over)\s)\d[\d,]*\+?\s(?!(?:${NOT_GOODS})\b)(?:[\w-]+\s)?(?!(?:${NOT_GOODS})\b)[a-z]+s\b${rest(60)}`, "gim"),
    re(String.raw`\b(?:kaafi|bahut) (?:saare|sare|saari|sari) (?:items?|products?|designs?)\b(?: hain?)?`),
  ],
  platform: [
    re(String.raw`\b(?:(?:on|with|using|keep|stay on|move to|prefer|use) )?(?:shopify|woo ?commerce|wordpress|magento|bigcommerce|squarespace|wix)\b(?: (?:or|and) (?:shopify|woo ?commerce|wordpress|magento|wix|custom))?`),
    re(String.raw`\bcustom(?:[- ](?:built|coded|made|store|site|website))\b|\bbuilt from scratch\b|\bcustom(?= please\b| hi\b|[,.!]|\s*$)`, "gim"),
  ],
  payment_methods: [re(String.raw`\b(?:pay (?:by|with|via|through|using) )?${PAY}(?:(?:,? (?:and|or|aur|&|plus|\+|through|via|with|using) |, |/)${PAY})*\b`)],
  shipping: [
    re(String.raw`\b(?:we |only |hum )*(?:ship|deliver|delivery|shipping)s?\b${rest(12)}?\b(?:across|all over|within|inside|only in|in|to|pure|pan)\b${rest(60)}`),
    re(String.raw`\b(?:shipping|delivery|we (?:only )?(?:ship|deliver)) (?:is |to )?(?:the )?(?:only )?(?:uk|us|usa|eu|india|europe|worldwide|local(?:ly)?|national(?:ly|wide)?|international(?:ly)?)\b${rest(60)}`),
    re(String.raw`\b\d+ ?(?:km|kms|miles?) (?:tak |radius |around )?(?:deliver|delivery|ke andar)\w*\b${rest(30)}`),
    re(String.raw`\b(?:deliver|delivery)\w* (?:within|in|upto|up to) \d+ ?(?:km|miles?)\b${rest(30)}`),
    re(String.raw`\b(?:free|flat(?: rate)?) (?:shipping|delivery)\b${rest(40)}`),
    re(String.raw`\b(?:ship|deliver|courier|shipping|delivery)\w*\b${rest(20)}?\b(?:shiprocket|delhivery|dtdc|blue ?dart|royal mail|usps|ups|fedex|dhl|evri|dpd)\b`),
  ],
  returns: [re(String.raw`\b(?:returns?|returned|exchanges?|refunds?)\b${rest(40)}?\b(?:\d+|seven|ten|fourteen|thirty|no)[ -]?days?\b${rest(40)}`), re(String.raw`\bno (?:returns?|exchanges?|refunds?)\b(?: or (?:returns?|exchanges?|refunds?))?`)],
  taxes: [re(String.raw`\b(?:gst|vat|sales tax|tax)\b${rest(12)}?\b(?:invoices?|bills?|included|inclusive|extra|calculated|added|registered|number)\b${rest(30)}`), re(String.raw`\b(?:invoices?|bills?) (?:with|for) ${rest(30)}`)],
  stock_orders: [
    re(String.raw`\b${WE}\s?(?:['’]ll |will |can )?(?:update|manage|handle|track|add)s? (?:the |our |all )?(?:stock|inventory|orders?)\b${rest(40)}`),
    re(String.raw`\b(?:order (?:alerts?|notifications?)|(?:alerts?|notifications?|email|sms|whatsapp(?: message)?) (?:for|on|when) (?:each |every |a )?(?:new )?orders?)\b`),
  ],
  customer_accounts: [
    re(String.raw`\bguests? (?:check ?out|can|should)\b${rest(50)}`),
    re(String.raw`\b(?:customers?|buyers?|shoppers?|users?) (?:need|can|should|must|will)\b${rest(20)}?\b(?:accounts?|log ?in|sign ?(?:in|up))\b${rest(30)}`),
    re(String.raw`\b(?:no|without(?: an?)?) (?:accounts?|log-?in|sign-?up|registration)\b`),
  ],
  product_content: [
    re(String.raw`\b${WE}\s?(?:['’]ll |will )?(?:have|provide|supply|send|take|write|give)s?\b${rest(30)}?\b(?:photos?|images?|pictures?|descriptions?)\b(?: and (?:the )?(?:photos?|images?|descriptions?|text))?`),
    re(String.raw`\b(?:all )?(?:product )?(?:photos?|images?|pictures?|descriptions?) (?:are|is) (?:all |already )?ready\b`),
    re(String.raw`\bphotos? (?:hum|main|mai|hai|hain|ready|bhej|de)\b${rest(30)}`),
    re(String.raw`\b(?:need|want) (?:a |the )?(?:product )?(?:photo ?shoot|photography)\b${rest(30)}`),
  ],
  store_accounts: [re(String.raw`\b(?:have|handle|own|manage|set up)\b${rest(20)}?\b(?:google play|app store|play store|apple|developer) (?:developer )?accounts?\b`)],
  data: [
    re(String.raw`\b\d[\d,.]*\+? ?(?:[a-z]+ ){1,4}(?:has|have|must|need|needs|will|should|to)\b${rest(20)}?\b(?:import|migrat|moved?|transfer)\w*\b(?: (?:from|in)\b${rest(30)})?`),
    re(String.raw`\b(?:import|migrate|transfer)\b${rest(40)}?\bfrom\b (?:our |the )?(?:old |existing |current )?${rest(30)}`),
  ],
  assets: [re(String.raw`\b${DESIGN_ITEM}(?:(?: design)?(?: (?:karna|karwana|banana|banwana) hai| chahiye)?(?:,? (?:and|aur|plus|&) |, )${DESIGN_ITEM})*\b`)],
  concepts_revisions: [re(String.raw`\b${NUMBER} (?:initial |first |design |different )?(?:options?|concepts?|directions?|ideas|drafts?|(?:revision |feedback )?rounds?(?: of (?:changes|revisions?|feedback|edits))?|revisions?)\b(?:${rest(24)}?\b${NUMBER} (?:rounds?|revisions?)(?: of (?:changes|revisions?|feedback|edits))?)?`)],
  audience: [re(String.raw`\b(?:our |the |my )?(?:ideal |target |typical |main )?(?:buyers?|customers?|guests?|clients?|audience|readers?|shoppers?|market) (?:is|are)\s${rest(80)}`), re(String.raw`\b(?:aimed at|targeting|appeals? to)\s${rest(60)}`)],
  style_refs: [re(String.raw`\b(?:love|like|similar to|inspired by|in the style of)(?: the)?(?: (?:look|style|feel|branding|design)s?)?(?: of)? (?<name>[a-z][\w&]+)(?: and [\w&]+(?: [\w&]+)?)?`)],
  formats_usage: [re(String.raw`\b(?:print-ready |vector |editable |layered |high-res )?(?:pdfs?|svgs?|eps|pngs?|ai files?|psds?|indesign files?)\b(?:(?:,| and| or| aur) (?:pdfs?|svgs?|eps|pngs?|ai files?))*(?: at \d+ ?dpi)?`)],
  // "Unlimited changes" is an answer nobody can price: it stays Unclear.
  revisions: [
    re(String.raw`\b(?:${NUMBER}|unlimited|multiple) (?:free )?(?:rounds? of (?:changes|revisions?|feedback|edits|corrections)|(?:revision|review|feedback) rounds?|revisions?)\b`),
    re(String.raw`\b(?:unlimited|free) (?:changes|edits|corrections)\b`),
  ],
  payment_terms: [
    re(String.raw`\b\d{1,3} ?(?:%|percent|per cent) (?:(?:in|as|as an|payment|will be|is) )?(?:advance|up ?-?front|deposit|(?:on|after|before) (?:start\w*|signing|completion|delivery|launch|handover|approval))\b${rest(50)}`),
    re(String.raw`\b(?:half|full payment|full amount|the rest|balance|remaining (?:payment|amount)) (?:in advance|up ?-?front|advance|(?:on|after|upon) (?:completion|handover|launch|delivery|approval))\b${rest(40)}`),
    re(String.raw`\b(?:we|i)(?:['’]ll| will| can| would)? (?:only )?pay (?:you )?(?:everything |the full amount |half )?(?:in advance|up ?-?front|(?:in|by) (?:${NUMBER} )?(?:equal |monthly )?(?:parts?|instal?ments?|stages?|milestones?|phases?)|(?:after|on|upon|once|when) (?:completion|handover|launch|delivery|approval|it['’]?s (?:done|live|ready|finished)|it is (?:done|live|ready|finished)|the (?:work|site|website|app|project)))\b${rest(40)}`),
    re(String.raw`\b(?:payment|pay) (?:in|by) ${NUMBER} (?:equal )?(?:parts?|instal?ments?|stages?|milestones?|phases?)\b${rest(30)}`),
    re(String.raw`\bnet[- ]?(?:7|14|15|30|45|60)\b(?: days| terms)?`),
    re(String.raw`\b(?:no|zero) (?:advance|deposit|up ?-?front)\b(?: payment)?`),
    re(String.raw`\b(?:\d{1,3} ?% )?advance (?:payment )?(?:de ?(?:dunga|dungi|denge|sakte)|mil ?jayega)\b`),
  ],
  ownership: [
    re(String.raw`\b(?:full |complete )?(?:ownership|copyright|usage rights)\b(?: (?:of|to|transferred)\b${rest(30)})?`),
    re(String.raw`\b(?:need|want|get|keep|own|give us|give me|send us|send me|hand over|include) (?:the |all |all the |all of the )?(?:final (?:files )?and )?source (?:files?|code)\b`),
  ],
  rights: [re(String.raw`\b(?:full |complete )?(?:ownership|copyright|rights|usage rights)\b(?: (?:of|to|transferred|must)\b${rest(30)})?`), re(String.raw`\bown (?:the |all )?(?:final )?(?:files|designs?|rights|artwork)\b`)],
  content_types: [re(String.raw`\b${CONTENT_PIECE}(?:(?:,? and |, )(?:\d+ )?${CONTENT_PIECE})*\b`)],
  quantity: [re(String.raw`\b\d[\d,]* (?:[a-z-]+ )?${CONTENT_PIECE}(?:(?:,? and |, )(?:\d+ )?${CONTENT_PIECE})*(?: (?:per|a|each|every) (?:day|week|month|quarter|year))?(?:,? (?:(?:of|at|around|about) )*[\d,]+ words(?: each)?)?`)],
  tone: [re(String.raw`\b(?:in |with )?an? (?:[\w-]+,? (?:and |but |yet )?){1,4}(?:tone|voice|style)\b`), re(String.raw`\b(?:the |our )?(?:tone|voice)(?: of voice)? (?:should be|is|must be|:)\s${rest(50)}`), re(String.raw`\b(?:simple|plain|clear|formal|casual) english\b${rest(50)}`)],
  review_publish: [re(String.raw`\b${WE}\s?(?:['’]ll |will )?(?:also )?(?:reviews?|approves?|checks?|publish(?:es)?|uploads?)\b${rest(70)}`)],
  deliverables: [re(String.raw`\b(?:an?|${NUMBER})[ -](?:[\w-]+ ){0,3}(?:films?|videos?|animations?|posters?|brochures?|presentations?|reports?|plans?|drawings?|models?|podcasts?|episodes?|photoshoots?|photo shoots?|workshops?|templates?|spreadsheets?|manuals?)\b`)],
  responsibilities: [re(String.raw`\b(?:we|i)(?:['’]ll| will) (?:supply|provide|send|bring|handle|arrange)\b${rest(80)}`), re(String.raw`\byou (?:will |should )?(?:handle|provide|bring|arrange|supply)\b${rest(60)}`)],
};

/** "We don't have a logo yet" answers nothing. */
const NEGATED = /\b(?:no|not|don['’]?t|doesn['’]?t|haven['’]?t|do not|does not|without|never|instead of|unable to)\b(?:(?!\b(?:and|but)\b)[^,.;!?\n])*$/i;
const isNegated = (text: string, span: Span) => NEGATED.test(text.slice(sentenceAround(text, span.start).start, span.start));
/** "No login needed" is itself the answer. */
const NEGATION_IS_ANSWER = new Set(["accounts", "customer_accounts", "returns", "payment_terms"]);

/** `rest(n)` stops after n characters, which can be in the middle of a word: that word is left out. */
const wholeWords = (m: RegExpExecArray, text: string) => (/[\p{L}\p{N}]$/u.test(m[0]) && /^[\p{L}\p{N}]/u.test(text.slice(m.index + m[0].length)) ? m[0].replace(/\s+\S*$/, "") : m[0]);

const clauseAt = (text: string, at: number) => {
  const s = sentenceAround(text, at);
  return text.slice(s.start, s.end);
};
/** "Online or cash, both fine" leaves open how people pay online. */
const cashOrOnline = (text: string, quote: string, span: Span) => /^(?:cash|cod|cash on delivery)$/i.test(quote) && /\bonline\b/i.test(clauseAt(text, span.start));

/** Every passage that answers the topic, in reading order. */
export function findEvidence(text: string, fieldKey: string): Evidence[] {
  const out: Evidence[] = [];
  for (const pattern of ANSWERS[fieldKey] ?? []) {
    for (const m of text.matchAll(pattern)) {
      // Where a name is expected ("the look of Fabindia"), it must be written like one.
      if (m.groups?.name && !/^\p{Lu}/u.test(m.groups.name)) continue;
      const quote = wholeWords(m, text).replace(/[\s,:–-]+$/, "").replace(/^[\s,]+/, "");
      const start = m.index + m[0].indexOf(quote);
      const span = { start, end: start + quote.length };
      if (!quote || (!NEGATION_IS_ANSWER.has(fieldKey) && isNegated(text, span))) continue;
      out.push({ quote, span, hedged: isHedged(text, span) || (fieldKey === "products" && /^(?:around|about|roughly|approx|nearly|almost|over|up ?to|kaafi|bahut)\b/i.test(quote)) || (fieldKey === "platform" && /\bor\b/i.test(quote)) || (fieldKey === "payment_methods" && cashOrOnline(text, quote, span)) || (fieldKey === "revisions" && /^(?:unlimited|multiple|free)\b/i.test(quote)) });
    }
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}

/** The passage that answers it best: a plain one before a hedged one, then the first. */
export function bestEvidence(text: string, fieldKey: string): Evidence | undefined {
  const all = findEvidence(text, fieldKey);
  return all.find((e) => !e.hedged) ?? all[0];
}

/** Two different kinds of people doing things with the product answers "who uses it". */
const ROLE = /\b(users|customers|members|clients|patients|students|parents|teachers|drivers|riders|owners|visitors|guests|staff|admins?|(?:office |store |project )?managers?|receptionists?|technicians|doctors|nurses|coaches|trainers|tutors|buyers|sellers|vendors|reps|agents|editors|volunteers|employees)\b(?= (?:can|could|should|must|will|need|needs|want|wants|get|see|view|book|list|pay|find|upload|register|log|add|approve|manage|pick|track|check|leave|order|reserve|submit|request)\b)/gi;
export function rolesEvidence(text: string): Evidence | undefined {
  const hits = [...text.matchAll(ROLE)];
  const first = hits[0];
  const second = hits.find((h) => h[0].toLowerCase() !== first?.[0].toLowerCase());
  if (!first) return undefined;
  const near = second && second.index - first.index < 200 && !/[\n]/.test(text.slice(first.index, second.index));
  const end = near ? second.index + second[0].length : first.index + first[0].length;
  return { quote: text.slice(first.index, end), span: { start: first.index, end }, hedged: !second };
}
