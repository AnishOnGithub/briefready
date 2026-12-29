/**
 * Hindi words in Latin letters, as clients type them. Points are named and questions are written in
 * English, so these words are taken off a title and never reach a question outside quotation marks.
 */

/** Never an English word, so one of them marks the text around it as Hinglish. */
const SURE =
  "chahiy?e|chaiy?e|hai|hain|hoga|hogi|jaye|jaaye|jaayega|jayega|karna|karne|karo|kare|karein|karwana|sake|sakta|sakte|sakti|sakein|paye|paaye|dena|dekh|dekhna|dikhe|dikhna|dikhana|bhi|aur|ke|ki|ka|ko|mein|pehle|jaisa|jaisi|jaise|wala|wali|wale|apni|apna|apne|mera|meri|mere|hamara|hamari|humara|humari|humein|hume|mujhe|ek|yeh|taki|lekin|nahi|nahin|sab|liye|banana hai|banao|bana|banwana|lagao|laga|daal|hona|bhai|kya|kitna|kaise|abhi|jaldi|accha|achha|saath|wahan|yahan|bhej|bhejna|chun|chuno|unko|unka|usme|isme|dukaan";
/** English words too. They go only next to one of the words above. */
const MAYBE = "ho|kar|do|de|le|se|me|par|pe|to|tak|add|rakh|online";
const SURE_RE = new RegExp(String.raw`(?<![\p{L}-])(?:${SURE})(?![\p{L}-])`, "iu");
const EDGE = new RegExp(String.raw`^(?:${SURE}|${MAYBE.replace("|online", "")})$`, "i");

export const hasHinglish = (s: string) => SURE_RE.test(s);

/** "fees online pay ho" → "pay fees online": the verb comes last in Hinglish and first in English. */
const DOES = /^(.+?)\s(book|order|pay|upload|download|track|share)$/i;
const DOES_END = /\s(?:ho|kar(?:e|ein|en|na ho|ne ka option|ne ki facility| sak\w+)|(?:lene|dene|dekhne|bhejne) ka option)$/i;
export function featureTitle(quote: string): string {
  const said = quote.trim();
  if (!DOES_END.test(said)) return plainTitle(said);
  const name = plainTitle(said.replace(DOES_END, ""));
  const m = name.match(DOES);
  return m ? `${m[2].toLowerCase()} ${m[1].replace(/^Online\b/, "online")}` : name;
}

/** "payment gateway chahiye" → "payment gateway"; "online order ho jaye" → "online order". English text is left alone. */
export function plainTitle(s: string): string {
  if (!hasHinglish(s)) return s;
  const words = s.trim().split(/\s+/);
  const isEdge = (w: string | undefined) => w !== undefined && EDGE.test(w.replace(/[.,;:!?]+$/, ""));
  while (words.length > 1 && isEdge(words.at(-1))) words.pop();
  while (words.length > 1 && isEdge(words[0])) words.shift();
  return words.join(" ").replace(/[.,;:!?]+$/, "");
}

/** Hindi words outside quotation marks: such a question cannot be sent to an English reader. */
export const hasLooseHinglish = (question: string) => hasHinglish(question.replace(/“[^”]*”|"[^"]*"|‘[^’]*’/g, " "));
