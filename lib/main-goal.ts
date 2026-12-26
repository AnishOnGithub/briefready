/**
 * "A website for my bakery" says what to build, not what it is for. AI models like to file it under
 * the main goal, which hides a question the freelancer needs to ask.
 */

const PROJECT = /\b(?:web\s?sites?|sites?|web\s?pages?|landing pages?|apps?|applications?|platforms?|portals?|shops?|stores?|systems?|software|tools?|dashboards?|marketplaces?|crm|logos?|branding|rebuild|redesign)\b/i;

/** Words that introduce a purpose or a result. "To be" and "to our" do not. */
const GOAL = new RegExp(
  [
    String.raw`\bso\b`,
    String.raw`\bin order to\b`,
    String.raw`\bto (?!be\b|have\b|our\b|my\b|the\b|a\b|an\b|us\b|me\b|you\b|it\b|this\b|that\b)[a-z]+`,
    String.raw`\b(?:goals?|aims?|purpose|objectives?|because)\b`,
    String.raw`\b(?:more|fewer|less|better|faster|easier|increase|grow|attract|boost|reduce|save|bring|improve|replace|instead of|stop|help)(?:s|ing)?\b`,
    String.raw`\b(?:taaki|taki|zyada|jyada|badhana|badhane)\b`,
  ].join("|"),
  "i",
);

/**
 * True when a point filed under the main goal only names the project. The client's words decide: a
 * goal that is only in the AI's wording does not count. Other scripts are read from the AI's wording,
 * because these patterns cannot read them.
 */
export function onlyNamesProject({ text, quote }: { text: string; quote?: string | null }): boolean {
  if (!quote) return false;
  const evidence = /\p{Script=Latin}/u.test(quote) ? quote : text;
  return PROJECT.test(`${quote} ${text}`) && !GOAL.test(evidence);
}
