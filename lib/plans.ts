/** The plan demo. Nothing here takes money or blocks anything for good: see docs/BUSINESS_MODEL.md. */

export type PlanId = "free" | "pro" | "team";
/** What a review is made with: the rules in the browser, or the AI and the rules. */
export type ReviewPlan = "quick" | "full";

export const FREE_AI_REVIEWS_PER_DAY = 3;

/** Until the end of 31 December 2026 in India, Preview access is on for everyone who has not switched it off. */
export const PREVIEW_UNTIL = Date.parse("2026-12-31T23:59:59+05:30");

export const PLANS: { id: PlanId; name: string; price: string; per: string; line: string }[] = [
  { id: "free", name: "Free", price: "₹0", per: "", line: "For the occasional request" },
  { id: "pro", name: "Pro", price: "₹499", per: "per month", line: "For freelancers who quote every week" },
  { id: "team", name: "Team", price: "₹1,499", per: "per month, up to 5 people", line: "For small studios" },
];

type Cell = true | false | string;
export const PLAN_FEATURES: { name: string; cells: Record<PlanId, Cell> }[] = [
  { name: "Rule check, brief, checklist, questions, copy and export", cells: { free: true, pro: true, team: true } },
  { name: "AI review and “Check this” flags", cells: { free: `${FREE_AI_REVIEWS_PER_DAY} per day`, pro: "Unlimited", team: "Unlimited" } },
  { name: "Conversation analysis, scope alerts and change notes", cells: { free: false, pro: true, team: true } },
  { name: "Shared checklists, team briefs and seats", cells: { free: false, pro: false, team: "Roadmap" } },
];

export const PRICE_NOTE = "Prices are a proposal. They start from what one AI review is estimated to cost at Gemini’s paid rate: less than ₹1.";
