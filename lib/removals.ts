import type { Span } from "./types";

/**
 * Removals in Hinglish, where the thing comes before the verb: "admin panel ki zarurat nahi hai",
 * "live chat nahi chahiye", "blog skip kar do", "UPI mat daalo". Which agreed point is meant is for the
 * caller to decide: here only the words are found.
 */
export interface Removal {
  /** What is not wanted, without "bhai", "ab" or "ki". */
  target: string;
  /** From the thing to the end of the verb. */
  span: Span;
}

const NO = "(?:nahi+n?|nahee|nhi|nai)";
const DO = "(?:do|dena|de(?:in|na)?|dijiye|dijiyega|dijie|dete hain?|karo|karna|karte hain?|lo)";
const TRIGGER = new RegExp(
  String.raw`(?<=[\p{L}\p{N}]\s+)(?:` +
    [
      String.raw`(?:ki\s+|ka\s+|ke\s+)?(?:(?:ab|abhi|koi|bhi|bilkul|filhaal|filhal)\s+)*(?:[zj]ar(?:u|oo)rat|need|requirement)\s+(?:(?:ab|abhi|bilkul)\s+)?${NO}(?:\s+(?:hai|hain|h|hogi|thi|padegi)\b)?`,
      String.raw`(?:(?:ab|abhi|bilkul|filhaal|filhal)\s+)*${NO}\s+(?:chahiy?e|chaiy?e|chahie|chahte|rakhna|rakhni|rakhenge|daalna|dalna)(?:\s+(?:hai|hain|ab|abhi)\b)?`,
      String.raw`(?:(?:ko|ab|abhi|please|pls)\s+)*(?:hata(?:\s+(?:hi\s+)?${DO}|o)|nikaa?l\s+${DO}|nikaalo|chh?od\s+(?:do|dena|dijiye)|rehne\s+(?:do|dena|dijiye)|(?:skip|drop|remove|cancel|delete)\s+(?:kar\s*)?${DO})`,
      String.raw`(?:(?:ab|abhi|please|pls)\s+)*(?:mat\s+(?:daa?lo|daa?lna|rakho|rakhna|lagao|lagana|banao|banana|add\s+kar(?:o|na))|add\s+mat\s+kar(?:o|na))`,
    ].join("|") +
    String.raw`)(?![\p{L}\p{N}])`,
  "giu",
);

/** Said around the thing, not its name. */
const EDGE = new Set("bhai bhaiya sir madam ji please pls ab abhi aur toh to phir fir waise wo woh vo ye yeh wahi hume humko humein hamein mujhe hum koi bhi hi ko ki ka ke filhaal filhal bilkul wala wali wale ek and also the so ok okay haan sorry actually dono teeno sab".split(" "));
/** A part with one of these is a statement of its own: "blog add kar do aur newsletter hata do". */
const VERB = /\b(?:kar|karo|karna|karte|do|dena|chahiy?e|chaiy?e|hai|hain|hoga|laga|lagao|daalo|dalo|add|bana|banao|rahega|raho|bhej)\b/i;
/** "admin panel mein login": the login. "blog ke liye photos": the photos. */
const LAST_PART = /^.*\b(?:mein|me|main|pe|par|andar|ke\s+liye|ka|ki|ke)\s+(?=\S)/i;
/** "blog hatane ki zarurat nahi" keeps the blog, "blog add karne ki zarurat nahi" does not. */
const ACTION = /\s+(?:([a-z]+)\s+)?([a-z]+ne)$/i;
const PUTS_IN = /^(?:add|include|integrate|build)$/i;
const PUTS_IN_NE = /^(?:daa?lne|banane|lagane|rakhne|jodne)$/i;
/** "blog mat hatao" and "blog nahi hatana" keep it. */
const KEEPS = /\b(?:mat|nahi+n?|nhi|na|bina|without)\s*$/i;
/** "blog nahi chahiye kya?" asks. "80k se zyada nahi chahiye" is a limit. */
const ASKS = /^\s*(?:hai\s+)?(?:kya\b|na\s*\?|\?)/i;
const LIMIT = /\bse\s+(?:zyada|jyada|zada|jada|upar|kam)\s*$/i;

const trim = (words: Array<{ w: string; at: number }>) => {
  const edge = (x: { w: string } | undefined) => x && EDGE.has(x.w.toLowerCase());
  while (edge(words[0])) words.shift();
  while (edge(words.at(-1))) words.pop();
  return words;
};

export function hinglishRemovals(text: string): Removal[] {
  const out: Removal[] = [];
  let from = 0;
  for (const m of text.matchAll(TRIGGER)) {
    const end = m.index + m[0].length;
    const lineStart = Math.max(from, ...[...text.slice(0, m.index).matchAll(/[.;:!?\n]/g)].map((x) => x.index + 1), 0);
    from = end;
    const before = text.slice(lineStart, m.index);
    if (KEEPS.test(before) || LIMIT.test(before) || ASKS.test(text.slice(end))) continue;
    // "live chat aur blog hata do", nearest first, up to a part that says something else.
    const parts = [...before.matchAll(/(?:(?!,|&|\/|\s(?:aur|and|or|ya)\s).)+/gi)].reverse();
    for (const [n, p] of parts.entries()) {
      if (VERB.test(n === 0 ? p[0].replace(/\s(?:add|include)\s+karne\s*$/i, "") : p[0])) break;
      const lead = p[0].match(LAST_PART)?.[0].length ?? 0;
      const words = trim([...p[0].slice(lead).matchAll(/[^\s,()“”"']+/g)].map((w) => ({ w: w[0], at: p.index + lead + w.index })));
      if (words.length === 0) continue;
      if (words.length > 5) break;
      const start = lineStart + words[0].at;
      const last = words.at(-1)!;
      const named = text.slice(start, lineStart + last.at + last.w.length);
      const action = n === 0 ? named.match(ACTION) : null;
      const karne = action && /^karne$/i.test(action[2]);
      if (action && !(karne ? PUTS_IN.test(action[1] ?? "") : PUTS_IN_NE.test(action[2]))) break;
      const target = action ? named.slice(0, action.index! + (karne || !action[1] ? 0 : 1 + action[1].length)) : named;
      if (target.trim()) out.push({ target: target.trim(), span: { start, end } });
      if (n > 4) break;
    }
  }
  return out;
}
