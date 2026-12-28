import { CHECKLISTS } from "./checklists";
import { ANSWER_ID, fieldLabel } from "./carry-over";
import { answersIn } from "./our-words";
import { PAIRS } from "./questions";
import { verifyQuotes } from "./quote-check";
import type { ClientQuestion, ProjectType, ReviewItem } from "./types";
import { detectVagueTerms } from "./vague-terms";

/**
 * Short answers mean nothing without their question: "Home, Shop and Contact", "6. no". The rules
 * read a reply as a text of its own and the AI is not shown our questions, so an answer that
 * stands under a question, or carries its number, is matched here to the topic it was about.
 */

const NOTHING = /^[\s\-–—.?]*$|^n\/?a\.?$/i;
const OPEN = /\?\s*$|\b(?:not sure|unsure|don['’]?t know|do not know|no idea|maybe|perhaps|possibly|tbd|tbc|let you know|will confirm|decide later|you (?:can )?(?:decide|tell me|suggest)|up to you|pata nahi|dekhte hain)\b/i;
const YES_NO = /^(?:yes|yep|yeah|sure|ok(?:ay)?|no|nope|haan?|ji|nahi|please|thanks|thank you|[\s,.!])+$/i;
/** "Which pages…?" is not answered by "yes". */
const ASKS_WHAT = /^(?:which|what|who|how|where|when)\b/i;
/** Amounts and dates have parsers. What those could not read is not settled. */
const PARSED = new Set(["budget", "deadline"]);

export interface Answer {
  question: string;
  fields: string[];
  text: string;
  /** Matched by its number alone, after the list of questions has changed. */
  guess?: boolean;
}

const fieldsOf = (items: ReviewItem[], q: ClientQuestion) => [...new Set(q.resolves.flatMap((id) => items.find((i) => i.id === id)?.checklistField ?? []))];

/** `asked`: the questions on screen, numbered as in the copied message. `changed`: the list may no longer be the one that was sent. */
export function matchAnswers(reply: string, asked: ClientQuestion[], items: ReviewItem[], type: ProjectType, changed: boolean): Answer[] {
  const { under, numbered } = answersIn(reply, asked.map((q) => q.text));
  const known = new Map<string, string[]>([
    ...PAIRS.map(([a, b, text]): [string, string[]] => [text, [a, b]]),
    ...CHECKLISTS[type].map((f): [string, string[]] => [f.question, [f.key]]),
    ...asked.map((q): [string, string[]] => [q.text, fieldsOf(items, q)]),
  ]);
  return under.length > 0
    ? under.flatMap(({ question, text }) => (known.has(question) ? [{ question, fields: known.get(question)!, text }] : []))
    : numbered.flatMap(({ n, text }) => (asked[n - 1] ? [{ question: asked[n - 1].text, fields: fieldsOf(items, asked[n - 1]), text, ...(changed ? { guess: true } : {}) }] : []));
}

/** Topics that are still Missing although the client answered the question about them. */
export function withAnswers(items: ReviewItem[], answers: Answer[], type: ProjectType, source: { request: string; reply?: string; ranges?: { id: string; start: number; end: number }[] }): ReviewItem[] {
  let out = items;
  for (const a of answers) {
    const text = a.text.trim();
    if (NOTHING.test(text)) continue;
    const topics = [...new Set(a.fields)];
    const open = topics.flatMap((f) => out.find((i) => i.label === "missing" && i.checklistField === f) ?? []);
    const vague = detectVagueTerms(text)[0];
    const reason = a.guess
      ? `Matched by its number to “${a.question.slice(0, 160)}”. Check that it fits`
      : OPEN.test(text) || vague
        ? "The client’s answer leaves this open"
        : topics.length > 1
          ? "One answer to a question about two topics. Check that it covers this one"
          : (YES_NO.test(text) && ASKS_WHAT.test(a.question)) || PARSED.has(topics[0])
            ? "The answer doesn’t say it clearly enough to price"
            : undefined;
    for (const m of open) {
      const label = m.own?.name ?? fieldLabel(type, m.checklistField);
      const point: ReviewItem = {
        id: `${ANSWER_ID}${m.checklistField}`, category: m.category, checklistField: m.checklistField, ...(m.own ? { own: m.own } : {}),
        label: reason ? "unclear" : "confirmed", ...(reason ? { reason } : {}),
        text: `${label ? `${label}: ` : ""}${text.replace(/\s+/g, " ")}`.slice(0, 400), quote: text.slice(0, 400), source: "rules", ...(source.reply === undefined ? {} : { origin: "reply" as const }),
      };
      const [checked] = verifyQuotes([point], source).items;
      // Only the client's own words, as they stand in the reply.
      if (checked?.quoteVerified) out = out.map((i) => (i === m ? checked : i));
    }
    // "Sell more pots online", said about the goal, is not a feature as well.
    if (topics.includes("purpose")) out = out.filter((i) => !(i.source === "rules" && i.category === "features" && i.quote && i.quote.length >= text.length * 0.8 && text.includes(i.quote)));
  }
  return out;
}
