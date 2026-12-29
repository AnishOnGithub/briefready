import type { Category, Priority, ProjectType } from "./types";

/**
 * Improvement 2: project-type checklists for Missing detection.
 *
 * Each project type lists the decisions a builder needs before quoting and starting.
 * Any field not covered by a Confirmed or Unclear item becomes a Missing item.
 */
export interface ChecklistField {
  key: string;
  category: Category;
  /** Short noun phrase, used in combined questions ("page list", "hosting and domain"). */
  name: string;
  /** Text of the Missing item. */
  missing: string;
  /** What is not settled, one line. */
  reason: string;
  /** One client-friendly question, at most 20 words. */
  question: string;
  priority: Priority;
  /** Matches an item's text/quote that covers this field (used for user and rule items). */
  match: RegExp;
}

const F = (f: ChecklistField) => f;

/* Fields shared by several project types */
const purpose = F({
  key: "purpose",
  category: "deliverables",
  name: "main goal",
  missing: "Purpose and goal of the project",
  reason: "What the project must achieve is not stated",
  question: "What is the main thing this project should achieve for your business?",
  priority: 2,
  match: /\b(goal|purpose|aim|objective|so that|in order to|to (get|attract|sell|grow|increase|help))\b/i,
});
const deadline = F({
  key: "deadline",
  category: "timeline",
  name: "deadline date",
  missing: "Deadline (a date)",
  reason: "No delivery date is given",
  question: "Is there a date you need this finished by, and is it fixed?",
  priority: 1,
  match: /\b(deadline|due|launch|live|by|before|until|date|asap|quickly|soon|week|month|january|february|march|april|may|june|july|august|september|october|november|december|\d{1,2}\/\d{1,2})\b/i,
});
const budget = F({
  key: "budget",
  category: "budget",
  name: "budget range",
  missing: "Budget",
  reason: "No budget or range is given",
  question: "Do you have a budget range in mind for this project?",
  priority: 1,
  match: /(budget|cost|price|fee|£|\$|€|\b\d+\s?k\b|afford|cheap|spend)/i,
});
const acceptance = F({
  key: "acceptance",
  category: "acceptance",
  name: "sign-off criteria",
  missing: "Acceptance criteria / definition of done",
  reason: "Nothing says how the work will be checked and signed off",
  question: "How will you decide the work is finished and ready to sign off?",
  priority: 2,
  match: /\b(sign[- ]?off|accept|approval|approve|done when|definition of done|acceptance|criteria|test(ed|ing)?|review rounds?)\b/i,
});
const maintenance = F({
  key: "maintenance",
  category: "technical",
  name: "support after launch",
  missing: "Maintenance and support after launch",
  reason: "Who looks after it after launch is not stated",
  question: "Will you need ongoing support or updates after launch?",
  priority: 3,
  match: /\b(maintain|maintenance|support|after launch|ongoing|updates? (after|and support)|retainer|look after)\b/i,
});
/** What a quote promises besides the work itself. Asked for every project type. */
const revisions = F({
  key: "revisions",
  category: "acceptance",
  name: "revision rounds",
  missing: "Number of revision rounds included",
  reason: "How many rounds of changes are included is not stated",
  question: "How many rounds of changes would you expect to be included?",
  // Never at the cost of a question that work cannot start without. Design work asks for it first.
  priority: 3,
  match: /\b(revisions?|rounds? of (?:changes|feedback|edits|corrections)|(?:review|feedback) rounds?)\b/i,
});
const paymentTerms = F({
  key: "payment_terms",
  category: "budget",
  name: "advance and payment schedule",
  missing: "Advance payment and payment schedule",
  reason: "Whether an advance is paid, and when the rest is due, is not stated",
  question: "Are you happy to pay part in advance, and the rest in stages or on completion?",
  priority: 1,
  match: /\b(advance (?:payment|amount|money)|payment in advance|payment (?:terms|schedule|stages|milestones)|final payment)\b/i,
});
const ownership = F({
  key: "ownership",
  category: "constraints",
  name: "ownership of the files",
  missing: "Who owns the final files and source files",
  reason: "Who owns the final files and the source files is not stated",
  question: "Do you need to own the final files and the source files?",
  priority: 3,
  match: /\b(ownership|copyright|source (?:files?|code)|usage rights|intellectual property)\b/i,
});
const contentOwner = F({
  key: "content_owner",
  category: "content_responsibilities",
  name: "who supplies text and images",
  missing: "Content owner (text and images)",
  reason: "Who writes the text and supplies the photos is not stated",
  question: "Will you provide the text and photos, or should we source them?",
  priority: 2,
  match: /\b(content|copy|copywriting|text|photos?|images?|pictures?|we('| wi)ll (provide|supply|send|write)|you (write|provide))\b/i,
});
const integrations = F({
  key: "integrations",
  category: "technical",
  name: "tools it must connect to",
  missing: "Integrations with other tools",
  reason: "Which existing tools or services it must connect to is not stated",
  question: "Does it need to connect to any tools you already use, like payments or a booking system?",
  priority: 2,
  match: /\b(integrat\w*|connect\w*|stripe|paypal|mailchimp|calendly|crm|api|zapier|hubspot|xero|quickbooks|google|square|payments?(?! (?:terms|schedule|stages|milestones|in advance)\b)|sync)\b/i,
});
const brandRefs = F({
  key: "brand_refs",
  category: "content_responsibilities",
  name: "brand and style references",
  missing: "Brand assets and style references",
  reason: "No logo, brand guide or examples of the wanted look are given",
  question: "Do you have a logo, brand colours, or examples of designs you like?",
  priority: 2,
  // "My clothing brand" is the business, not its look.
  match: /\b(logo|\w+ (?:jaisa|jaisi|jaise)(?: (?:look|design|site|app|kuch))?|(?<!\b(?:my|our|mere|apni|apna|a|an|the|\w+ing|coffee|tea|food|fashion|skincare|beauty|d2c|jewell?ery)\s)brand|brand(?=(?:ing)? (?:colou?rs?|guide\w*|book|assets?|identity|kit|fonts?|logo))|colou?rs?|fonts?|style guide|look|feel|style|examples?|references?|inspiration|like (the|this))\b/i,
});

const WEBSITE: ChecklistField[] = [
  purpose,
  F({
    key: "pages",
    category: "deliverables",
    name: "page list",
    missing: "Page list and page count",
    reason: "Which pages are needed, and how many, is not stated",
    question: "Which pages do you need, for example home, about, services, contact?",
    priority: 1,
    match: /\b(pages?|home ?page|about( us)?|landing|sitemap|gallery|menu page|contact page|one[- ]pager|single[- ]page)\b/i,
  }),
  F({
    key: "features",
    category: "features",
    name: "key features",
    missing: "Key features (forms, booking, shop, login, blog)",
    reason: "Which features the site needs is not stated",
    question: "Which features do you need, such as a contact form, booking, online shop or blog?",
    priority: 1,
    match: /\b(form|booking|book|shop|store|e-?commerce|checkout|order|login|log in|account|blog|news|search|newsletter|map|chat|reviews?)\b/i,
  }),
  contentOwner,
  brandRefs,
  F({
    key: "cms",
    category: "technical",
    name: "editing needs",
    missing: "CMS (editing tool)",
    reason: "Whether you need to edit the site yourselves is not stated",
    question: "Will your team need to update the site yourselves after launch?",
    priority: 2,
    match: /\b(cms|wordpress|webflow|squarespace|wix|shopify|edit|update (it|the site|content)|manage content|admin)\b/i,
  }),
  F({
    key: "hosting_domain",
    category: "technical",
    name: "hosting and domain",
    missing: "Hosting and domain",
    reason: "Who provides hosting and the domain name is not stated",
    question: "Do you already have a domain name and hosting, or should we set them up?",
    priority: 2,
    match: /\b(host(ing|ed)?|domain|\.com|\.co\.uk|server|dns|vercel|netlify)\b/i,
  }),
  integrations,
  F({
    key: "seo",
    category: "technical",
    name: "search visibility",
    missing: "SEO needs",
    reason: "Whether search engine visibility is part of the job is not stated",
    question: "Is showing up well in Google search part of what you need from us?",
    priority: 3,
    match: /\b(seo|search engines?|google (search|ranking)|rank(ing)?|keywords?)\b/i,
  }),
  deadline,
  budget,
  paymentTerms,
  acceptance,
  revisions,
  maintenance,
  ownership,
];

/** What decides the price of a shop. The generic website topics (search, editing tool, hosting) are left out. */
const ONLINE_STORE: ChecklistField[] = [
  F({
    key: "products",
    category: "deliverables",
    name: "products and variants",
    missing: "Product catalogue size and variants",
    reason: "How many products, and in which sizes or colours, is not stated",
    question: "Roughly how many products will you sell, and do they come in sizes or colours?",
    priority: 1,
    match: /\b(\d+\+? (?:\w+ ){0,3}\w+|products?|items?|skus?|variants?|sizes?|colou?rs?|catalogues?|catalogs?|designs?|collections?|saman|maal)\b/i,
  }),
  F({
    key: "platform",
    category: "technical",
    name: "store platform",
    missing: "Platform: Shopify, WooCommerce or custom",
    reason: "What the store is built on is not stated",
    question: "Should the store run on Shopify, WooCommerce or something custom?",
    priority: 1,
    match: /\b(shopify|woo ?commerce|wordpress|magento|bigcommerce|squarespace|wix|dukaan app|custom(?:[- ](?:built|coded|made|site|store|code))?|from scratch|platform)\b/i,
  }),
  F({
    key: "payment_methods",
    category: "technical",
    name: "payment provider and methods",
    missing: "Payment provider and methods",
    reason: "Which provider, and whether UPI, cards or cash on delivery, is not stated",
    question: "How will customers pay: UPI, cards or cash on delivery, and do you have a payment provider?",
    priority: 1,
    match: /\b(upi|(?:credit |debit )?cards?|cash|cod|razorpay|stripe|paypal|paytm|phonepe|payu|cashfree|ccavenue|klarna|apple pay|google pay|gpay|net ?banking|emi|bank transfer)\b/i,
  }),
  F({
    key: "pages",
    category: "deliverables",
    name: "page list",
    missing: "Page list",
    reason: "Which pages the store needs is not stated",
    question: "Which pages do you need, for example home, shop or catalogue, product page, cart, checkout?",
    priority: 3,
    match: /\b(pages?|home ?page|about us|sitemap|contact page)\b/i,
  }),
  F({
    key: "shipping",
    category: "features",
    name: "shipping and delivery",
    missing: "Shipping and delivery: areas, charges, courier",
    reason: "Where you deliver, what it costs and who delivers is not stated",
    question: "Where will you deliver, what will you charge for it, and which courier do you use?",
    priority: 2,
    match: /\b(ship\w*|deliver(?:y|ies|s|ed|ing)?|courier|postage|dispatch|shiprocket|delhivery|royal mail|usps|ups|fedex|dhl)\b/i,
  }),
  F({
    key: "returns",
    category: "constraints",
    name: "returns and exchanges",
    missing: "Returns and exchanges policy",
    reason: "Whether customers can return or exchange, and how, is not stated",
    question: "Can customers return or exchange items, and within how many days?",
    priority: 2,
    match: /\b(returns?|returned|exchanges?|refunds?|wapas)\b/i,
  }),
  F({
    key: "taxes",
    category: "technical",
    name: "taxes and invoices",
    missing: "Taxes and invoices",
    reason: "Which taxes apply, and whether customers need invoices, is not stated",
    question: "Do prices include tax, and should each order get an invoice, for example with GST?",
    priority: 2,
    match: /\b(tax(?:es)?|gst(?:in)?|vat|invoices?|bills?|billing)\b/i,
  }),
  F({
    key: "stock_orders",
    category: "content_responsibilities",
    name: "stock and orders",
    missing: "Stock and order management",
    reason: "Who updates stock, and how you hear about new orders, is not stated",
    question: "Who will keep stock up to date, and how do you want to hear about new orders?",
    priority: 2,
    match: /\b(stock|inventory|order (?:alerts?|management|notifications?)|new orders?|out of stock)\b/i,
  }),
  F({
    key: "customer_accounts",
    category: "features",
    name: "customer accounts",
    missing: "Customer accounts and guest checkout",
    reason: "Whether customers sign in, or can buy as a guest, is not stated",
    question: "Should customers create an account, or can they also buy as a guest?",
    priority: 2,
    match: /\b(guests?|(?:customer|user|buyer|shopper|create|make an?|without an?) accounts?|log ?in|sign ?(?:in|up)|otp)\b/i,
  }),
  F({
    key: "product_content",
    category: "content_responsibilities",
    name: "product photos and descriptions",
    missing: "Product photos and descriptions",
    reason: "Who supplies the photos and writes the descriptions is not stated",
    question: "Will you supply the product photos and descriptions, or should we make them?",
    priority: 2,
    match: /\b(photos?|photographs?|photography|photoshoot|pictures?|images?|descriptions?)\b/i,
  }),
  brandRefs,
  deadline,
  budget,
  paymentTerms,
  acceptance,
  revisions,
  maintenance,
  ownership,
];

const MOBILE_APP: ChecklistField[] = [
  purpose,
  F({
    key: "platforms",
    category: "deliverables",
    name: "platforms",
    missing: "Platforms (iOS, Android, or both)",
    reason: "Which phones the app must run on is not stated",
    question: "Should the app work on iPhone, Android, or both?",
    priority: 1,
    match: /\b(ios|iphone|ipad|android|both platforms|cross[- ]platform|app store|play store)\b/i,
  }),
  F({
    key: "core_features",
    category: "features",
    name: "core features",
    missing: "Core features and screens",
    reason: "What users must be able to do in the app is not listed",
    question: "What are the three to five main things users must be able to do in the app?",
    priority: 1,
    match: /\b(book|booking|timetable|schedule|notifications?|profile|chat|feed|map|track|payments?|order|search|screens?|features?)\b/i,
  }),
  F({
    key: "accounts",
    category: "features",
    name: "user accounts",
    missing: "User accounts and login",
    reason: "Whether users sign in, and how, is not stated",
    question: "Will users need to create an account and log in?",
    priority: 1,
    match: /\b(log ?in|sign ?(in|up)|accounts?|register|registration|password|profile)\b/i,
  }),
  F({
    key: "admin",
    category: "content_responsibilities",
    name: "who updates content",
    missing: "Admin / who updates content",
    reason: "Who keeps the app's content up to date, and how, is not stated",
    question: "Who on your team will update the app's content, and how often?",
    priority: 2,
    match: /\b(admin|staff|update|manage|dashboard|back ?office|content)\b/i,
  }),
  brandRefs,
  integrations,
  F({
    key: "store_accounts",
    category: "technical",
    name: "app store accounts",
    missing: "App store accounts and publishing",
    reason: "Who owns the App Store / Google Play accounts and publishes is not stated",
    question: "Do you have Apple and Google developer accounts, or should we help set them up?",
    priority: 2,
    match: /\b(app store|play store|developer account|publish(ing)?|testflight)\b/i,
  }),
  deadline,
  budget,
  paymentTerms,
  acceptance,
  revisions,
  maintenance,
  ownership,
];

const WEB_APP: ChecklistField[] = [
  purpose,
  F({
    key: "users_roles",
    category: "deliverables",
    name: "user types",
    missing: "Users and roles",
    reason: "Who uses the app, and with which permissions, is not stated",
    question: "Who will use the system, and do different people need different access?",
    priority: 1,
    match: /\b(users?|roles?|admins?|customers?|staff|team|permissions?|clients?)\b/i,
  }),
  F({
    key: "core_features",
    category: "features",
    name: "core features",
    missing: "Core features and workflows",
    reason: "What users must be able to do is not listed",
    question: "What are the main tasks people must be able to do in the system?",
    priority: 1,
    match: /\b(dashboard|reports?|upload|invoice|track|manage|search|export|import|workflow|features?|book|order)\b/i,
  }),
  F({
    key: "accounts",
    category: "features",
    name: "login",
    missing: "Login and authentication",
    reason: "How people sign in is not stated",
    question: "How should people log in, for example email and password, or Google?",
    priority: 1,
    match: /\b(log ?in|sign ?(in|up)|auth\w*|sso|password|accounts?)\b/i,
  }),
  F({
    key: "data",
    category: "content_responsibilities",
    name: "existing data",
    missing: "Existing data and migration",
    reason: "Whether existing data must be moved in is not stated",
    question: "Is there existing data, like spreadsheets, that must be moved into the new system?",
    priority: 2,
    match: /\b(data|spreadsheet|excel|csv|migrat\w*|import|database|records)\b/i,
  }),
  brandRefs,
  integrations,
  F({
    key: "hosting",
    category: "technical",
    name: "hosting",
    missing: "Hosting and environments",
    reason: "Where it runs and who pays for hosting is not stated",
    question: "Do you have a preferred place to host it, or should we recommend one?",
    priority: 2,
    match: /\b(host(ing|ed)?|cloud|aws|azure|server|domain|vercel)\b/i,
  }),
  deadline,
  budget,
  paymentTerms,
  acceptance,
  revisions,
  maintenance,
  ownership,
];

const DESIGN_BRANDING: ChecklistField[] = [
  F({
    key: "assets",
    category: "deliverables",
    name: "list of design items",
    missing: "Exact list of design items",
    reason: "Which design pieces are included is not fully listed",
    question: "Which design items do you need, for example logo, colours, business cards, packaging?",
    priority: 1,
    match: /\b(logo|palette|colou?rs?|packaging|labels?|(?:business|visiting) cards?|banners?|brand guide|style guide|typography|fonts?|icons?|stationery|signage|social media)\b/i,
  }),
  F({
    key: "concepts_revisions",
    category: "deliverables",
    name: "options and revision rounds",
    missing: "Number of concepts and revision rounds",
    reason: "How many first options and rounds of changes are included is not stated",
    question: "How many first design options, and how many rounds of changes, would you expect?",
    priority: 1,
    match: /\b(\d+|one|two|three|four|five) (options?|concepts?|directions?|rounds?|revisions?)\b|\brevisions?\b|\brounds? of\b/i,
  }),
  F({
    key: "audience",
    category: "deliverables",
    name: "target customers",
    missing: "Target audience",
    reason: "Who the brand must appeal to is not stated",
    question: "Who are your ideal customers, and which competitors do they compare you with?",
    priority: 2,
    match: /\b(audience|customers?|market|competitors?|demographic|for (young|families|professionals))\b/i,
  }),
  F({
    key: "style_refs",
    category: "content_responsibilities",
    name: "style examples",
    missing: "Style references",
    reason: "No examples of the wanted look are given",
    question: "Could you share two or three brands or designs whose look you like?",
    priority: 2,
    match: /\b(examples?|references?|inspiration|like (the|this)|mood ?board|similar to)\b/i,
  }),
  F({
    key: "formats_usage",
    category: "technical",
    name: "file formats and where it is used",
    missing: "File formats and where the designs will be used",
    reason: "Print or digital use, sizes and file types are not stated",
    question: "Where will the designs be used, print, web or both, and which file types do you need?",
    priority: 2,
    match: /\b(print\w*|digital|web|svg|pdf|png|eps|ai files?|formats?|sizes?|dimensions?|cmyk|rgb)\b/i,
  }),
  F({
    key: "rights",
    category: "constraints",
    name: "ownership of the files",
    missing: "Who owns the final files and source files",
    reason: "Who owns the final designs and the source files is not stated",
    question: "Do you need full ownership of the final designs and source files?",
    priority: 3,
    match: /\b(own(ership)?|rights|licen[cs]e|copyright|source files|trademark)\b/i,
  }),
  deadline,
  budget,
  paymentTerms,
  acceptance,
];

const CONTENT: ChecklistField[] = [
  F({
    key: "content_types",
    category: "deliverables",
    name: "content types",
    missing: "Content types",
    reason: "What kind of content is needed is not fully stated",
    question: "What kind of content do you need, for example blog posts, web pages or social posts?",
    priority: 1,
    match: /\b(blog|articles?|posts?|copy|newsletter|scripts?|captions?|case stud(y|ies)|web pages?|emails?)\b/i,
  }),
  F({
    key: "quantity",
    category: "deliverables",
    name: "how many pieces",
    missing: "Quantity and length",
    reason: "How many pieces, and how long, is not stated",
    question: "How many pieces do you need, and roughly how long should each be?",
    priority: 1,
    match: /\b\d[\d,]*\s*((blog\s+)?posts?|articles?|words?|pages?|pieces?|per (week|month))\b|\bwords?\b/i,
  }),
  F({
    key: "audience_topics",
    category: "content_responsibilities",
    name: "topics and readers",
    missing: "Topics and audience",
    reason: "What to write about and for whom is not stated",
    question: "Who are the readers, and which topics should we cover?",
    priority: 2,
    match: /\b(audience|readers?|topics?|about|customers?)\b/i,
  }),
  F({
    key: "tone",
    category: "content_responsibilities",
    name: "tone of voice",
    missing: "Tone of voice",
    reason: "How the writing should sound is not stated",
    question: "How should the writing sound, for example formal, warm, playful?",
    priority: 2,
    match: /\b(tone|voice|formal|casual|playful|style)\b/i,
  }),
  F({
    key: "review_publish",
    category: "technical",
    name: "review and publishing",
    missing: "Review process and publishing",
    reason: "Who approves and who publishes is not stated",
    question: "Who will review the drafts, and who publishes them?",
    priority: 2,
    match: /\b(review|approve|publish\w*|upload|post (it|them))\b/i,
  }),
  F({
    key: "seo",
    category: "technical",
    name: "search keywords",
    missing: "SEO keywords",
    reason: "Whether content must target search keywords is not stated",
    question: "Are there search keywords you want the content to target?",
    priority: 3,
    match: /\b(seo|keywords?|search|rank(ing)?)\b/i,
  }),
  deadline,
  budget,
  paymentTerms,
  acceptance,
  revisions,
  ownership,
];

const OTHER: ChecklistField[] = [
  purpose,
  F({
    key: "deliverables",
    category: "deliverables",
    name: "exact deliverables",
    missing: "Exact deliverables",
    reason: "What exactly will be handed over is not stated",
    question: "What exactly should we hand over at the end of the project?",
    priority: 1,
    match: /\b(deliver\w*|hand over|build|create|design|make|produce)\b/i,
  }),
  F({
    key: "responsibilities",
    category: "content_responsibilities",
    name: "who provides what",
    missing: "Who provides what",
    reason: "What you will supply versus what we create is not stated",
    question: "What will you provide, and what should we create from scratch?",
    priority: 2,
    match: /\b(provide|supply|we('| wi)ll|you('| wi)ll|our team)\b/i,
  }),
  deadline,
  budget,
  paymentTerms,
  acceptance,
  revisions,
  ownership,
];

export const CHECKLISTS: Record<ProjectType, ChecklistField[]> = {
  website: WEBSITE,
  online_store: ONLINE_STORE,
  mobile_app: MOBILE_APP,
  web_app: WEB_APP,
  design_branding: DESIGN_BRANDING,
  content: CONTENT,
  other: OTHER,
};

export function getChecklist(type: ProjectType): ChecklistField[] {
  return CHECKLISTS[type];
}

export function findField(type: ProjectType, key: string | undefined): ChecklistField | undefined {
  if (!key) return undefined;
  return CHECKLISTS[type].find((f) => f.key === key);
}
