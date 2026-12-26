/** Paid-tier prices in US dollars per million tokens, from ai.google.dev/gemini-api/docs/pricing (read December 2026). Output includes thinking. */
export const PRICES: Record<string, { input: number; output: number; note: string }> = {
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5, note: "$0.30 in and $2.50 out per million tokens" },
  // Half this price until 31 December 2026: $0.75 and $3.75.
  "gemini-3.8-flash": { input: 1.5, output: 7.5, note: "$1.50 in and $7.50 out per million tokens, the rate from 1 January 2027" },
  "gemini-helium": { input: 1.5, output: 7.5, note: "$1.50 in and $7.50 out per million tokens" },
};
