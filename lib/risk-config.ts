import type { ProjectType } from "./types";

/**
 * When a budget is low for a long feature list. These figures are the author's own judgement of what
 * a freelancer in India, the UK or the US would call too little for five or more features. They come
 * from no survey, and they decide nothing but one line of advice. Change them here.
 */
export const LOW_BUDGET: Record<ProjectType, { INR: number; GBP: number; USD: number }> = {
  website: { INR: 30_000, GBP: 800, USD: 1_000 },
  online_store: { INR: 50_000, GBP: 1_500, USD: 2_000 },
  mobile_app: { INR: 150_000, GBP: 5_000, USD: 6_000 },
  web_app: { INR: 150_000, GBP: 5_000, USD: 6_000 },
  design_branding: { INR: 10_000, GBP: 300, USD: 400 },
  content: { INR: 10_000, GBP: 300, USD: 400 },
  other: { INR: 20_000, GBP: 500, USD: 600 },
};
/** From this many features on, the budget is compared with the table. */
export const MANY_FEATURES = 5;
/** "Simple" with this many features is not simple. */
export const NOT_SIMPLE = 4;
/** Warning signs needed for each level. Fewer is low. */
export const MEDIUM_FROM = 2;
export const HIGH_FROM = 3;
