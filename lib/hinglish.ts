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
