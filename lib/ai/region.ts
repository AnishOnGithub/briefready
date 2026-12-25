/**
 * Google's Gemini API terms: "You may use only Paid Services when making API Clients available to
 * users in the European Economic Area, Switzerland, or the United Kingdom."
 * On the free tier, visitors from these countries get the rule-based review instead.
 */
const PAID_ONLY = new Set([
  // EU
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU",
  "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  // Parts of EU countries that have their own country code
  "AX", "GF", "GP", "MF", "MQ", "RE", "YT",
  // Rest of the EEA, Switzerland, United Kingdom
  "IS", "LI", "NO", "CH", "GB",
]);

/** Vercel adds this header to every request. It is absent in local development. */
export const COUNTRY_HEADER = "x-vercel-ip-country";

export const needsPaidTier = (country: string | null | undefined) => PAID_ONLY.has(country?.trim().toUpperCase() ?? "");
