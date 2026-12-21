import { SAMPLES } from "./samples";
import type { ModelOutput } from "./types";

/**
 * Demo mode (no ANTHROPIC_API_KEY): pre-computed analyses for the three sample requests,
 * written by hand in the exact shape the model returns. They go through the same quote check,
 * checklist merge and question builder as live output, so judges see the full flow.
 * Clearly marked "Demo" in the UI.
 */
const DEMO: Record<string, ModelOutput> = {
  website: {
    projectType: "website",
    summary: "A website for a small bakery with a menu and a contact form.",
    items: [
      { ref: "i1", category: "deliverables", label: "confirmed", text: "A website for a small bakery", quote: "We run a small bakery and need a modern website", reason: null, checklistField: null, from: "request" },
      { ref: "i2", category: "features", label: "confirmed", text: "Customers can see the menu", quote: "Customers should be able to see our menu", reason: null, checklistField: "features", from: "request" },
      { ref: "i3", category: "features", label: "confirmed", text: "Contact form", quote: "We also want a contact form", reason: null, checklistField: "features", from: "request" },
      { ref: "i4", category: "features", label: "unclear", text: "Online cake ordering", quote: "maybe order cakes online", reason: "'maybe' leaves it undecided whether online ordering is in scope", checklistField: null, from: "request" },
      { ref: "i5", category: "timeline", label: "unclear", text: "Wanted quickly", quote: "built quickly", reason: "'quickly' has no date", checklistField: "deadline", from: "request" },
      { ref: "i6", category: "constraints", label: "unclear", text: "Look and feel: modern and clean", quote: "look clean", reason: "'modern' and 'clean' are tastes, not a spec: no examples given", checklistField: "brand_refs", from: "request" },
      { ref: "i7", category: "acceptance", label: "unclear", text: "Must work well on phones", quote: "work well on phones", reason: "'work well' has no measurable test", checklistField: null, from: "request" },
      { ref: "i8", category: "budget", label: "missing", text: "Budget", quote: null, reason: "The client asks for a price but gives no budget or range", checklistField: "budget", from: "request" },
      { ref: "i9", category: "deliverables", label: "missing", text: "Page list and page count", quote: null, reason: "Which pages are needed, and how many, is not stated", checklistField: "pages", from: "request" },
      { ref: "i10", category: "content_responsibilities", label: "missing", text: "Who supplies the menu text and photos", quote: null, reason: "Who writes the text and provides cake photos is not stated", checklistField: "content_owner", from: "request" },
      { ref: "i11", category: "technical", label: "missing", text: "How online orders are paid for", quote: null, reason: "If cakes can be ordered online, payment handling is not stated", checklistField: "integrations", from: "request" },
    ],
    questions: [
      { priority: 1, text: "Which pages do you need, for example home, menu, about and contact?", resolves: ["i9"] },
      { priority: 1, text: "When you say “quickly”, what date do you need the site live by?", resolves: ["i5"] },
      { priority: 1, text: "Do you have a budget range in mind for the website?", resolves: ["i8"] },
      { priority: 1, text: "Should customers definitely be able to order and pay for cakes online?", resolves: ["i4", "i11"] },
      { priority: 2, text: "Will you provide the menu text and cake photos, or should we source them?", resolves: ["i10"] },
      { priority: 2, text: "Could you share two or three websites whose look you like?", resolves: ["i6"] },
    ],
  },
  mobile_app: {
    projectType: "mobile_app",
    summary: "An iOS and Android app for a fitness studio's members, live before 1 March 2027.",
    items: [
      { ref: "i1", category: "deliverables", label: "confirmed", text: "An app for fitness studio members", quote: "want an iOS and Android app for our members", reason: null, checklistField: null, from: "request" },
      { ref: "i2", category: "deliverables", label: "confirmed", text: "Platforms: iOS and Android", quote: "iOS and Android app", reason: null, checklistField: "platforms", from: "request" },
      { ref: "i3", category: "features", label: "confirmed", text: "Members can book classes", quote: "Members should be able to book classes", reason: null, checklistField: "core_features", from: "request" },
      { ref: "i4", category: "features", label: "confirmed", text: "Weekly timetable view", quote: "see the weekly timetable", reason: null, checklistField: "core_features", from: "request" },
      { ref: "i5", category: "features", label: "confirmed", text: "Push notifications before a class starts", quote: "get push notifications before a class starts", reason: null, checklistField: "core_features", from: "request" },
      { ref: "i6", category: "content_responsibilities", label: "confirmed", text: "Client already has a logo and brand colours", quote: "We already have a logo and brand colours", reason: null, checklistField: "brand_refs", from: "request" },
      { ref: "i7", category: "timeline", label: "confirmed", text: "Live before 1 March 2027", quote: "We'd like the app live before 1 March 2027", reason: null, checklistField: "deadline", from: "request" },
      { ref: "i8", category: "budget", label: "unclear", text: "Budget around £15,000", quote: "Our budget is around £15,000", reason: "'around' makes it unclear whether £15,000 is a firm limit", checklistField: "budget", from: "request" },
      { ref: "i9", category: "technical", label: "unclear", text: "Payments, possibly through Stripe", quote: "Payments should be handled somehow, maybe Stripe?", reason: "What is paid for, and the provider, is undecided ('somehow', 'maybe')", checklistField: "integrations", from: "request" },
      { ref: "i10", category: "content_responsibilities", label: "unclear", text: "Staff update the timetable themselves", quote: "Ideally it's simple for our staff to update the timetable", reason: "'Ideally' and 'simple' leave the admin tool's scope open", checklistField: "admin", from: "request" },
      { ref: "i11", category: "features", label: "missing", text: "User accounts and login", quote: null, reason: "Whether members sign in, and how, is not stated", checklistField: "accounts", from: "request" },
      { ref: "i12", category: "technical", label: "missing", text: "Existing booking or membership system", quote: null, reason: "Whether bookings must sync with a current system is not stated", checklistField: null, from: "request" },
    ],
    questions: [
      { priority: 1, text: "What should members pay for in the app: classes, memberships, or both?", resolves: ["i9"] },
      { priority: 1, text: "Is £15,000 a firm maximum, or a rough guide?", resolves: ["i8"] },
      { priority: 1, text: "Will members log in with their own account?", resolves: ["i11"] },
      { priority: 2, text: "Do you already use a booking or membership system the app should connect to?", resolves: ["i12"] },
      { priority: 2, text: "Besides the timetable, what should staff be able to update themselves?", resolves: ["i10"] },
    ],
  },
  branding: {
    projectType: "design_branding",
    summary: "A logo, colour palette and packaging design for 3 bag sizes for the Ember & Oak coffee roastery.",
    items: [
      { ref: "i1", category: "deliverables", label: "confirmed", text: "Logo for Ember & Oak coffee roastery", quote: "a coffee roastery called Ember & Oak and need a logo", reason: null, checklistField: "assets", from: "request" },
      { ref: "i2", category: "deliverables", label: "confirmed", text: "Colour palette", quote: "a colour palette", reason: null, checklistField: "assets", from: "request" },
      { ref: "i3", category: "deliverables", label: "confirmed", text: "Packaging design for 3 bag sizes", quote: "packaging design for 3 bag sizes", reason: null, checklistField: "assets", from: "request" },
      { ref: "i4", category: "content_responsibilities", label: "confirmed", text: "Client prints the bags", quote: "We'll print the bags ourselves", reason: null, checklistField: null, from: "request" },
      { ref: "i5", category: "constraints", label: "unclear", text: "Look: premium but friendly", quote: "premium but friendly", reason: "'premium' and 'friendly' are tastes: no references given", checklistField: "style_refs", from: "request" },
      { ref: "i6", category: "timeline", label: "unclear", text: "Deadline ASAP", quote: "Deadline is ASAP", reason: "'ASAP' has no date", checklistField: "deadline", from: "request" },
      { ref: "i7", category: "deliverables", label: "unclear", text: "A few first options", quote: "a few options", reason: "'a few' gives no number, and revision rounds are not mentioned", checklistField: "concepts_revisions", from: "request" },
      { ref: "i8", category: "technical", label: "missing", text: "Print specifications for the bags", quote: null, reason: "Bag dimensions, printer and file requirements are not given", checklistField: "formats_usage", from: "request" },
      { ref: "i9", category: "budget", label: "missing", text: "Budget", quote: null, reason: "No budget or range is given", checklistField: "budget", from: "request" },
    ],
    questions: [
      { priority: 1, text: "Is there a date you need the designs by, for example a launch or print date?", resolves: ["i6"] },
      { priority: 1, text: "Do you have a budget range in mind for this work?", resolves: ["i9"] },
      { priority: 1, text: "How many first options, and how many rounds of changes, would you like?", resolves: ["i7"] },
      { priority: 2, text: "Could you share two or three brands whose look feels “premium but friendly” to you?", resolves: ["i5"] },
      { priority: 2, text: "What are the bag sizes, and does your printer need specific file types?", resolves: ["i8"] },
    ],
  },
};

const norm = (s: string) => s.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();

/** Pre-computed output for a sample request, or null if the text is not one of the samples. */
export function demoOutputFor(text: string): ModelOutput | null {
  const n = norm(text);
  const sample = SAMPLES.find((s) => norm(s.text) === n);
  return sample ? DEMO[sample.id] : null;
}
