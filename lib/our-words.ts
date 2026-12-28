import { CHECKLISTS } from "./checklists";
import { questionsToMessage } from "./brief";
import { PAIR_TEXTS } from "./questions";

/**
 * Clients often answer underneath the questions they were sent. Those lines are ours, and their
 * examples ("payments or a booking system") are nothing the client said, so they are taken out
 * before a reply is read.
 */

/** One character for one character, so positions stay the same. */
const level = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s/g, " ");
/** "3. ", "- ", "> 2) ", "Q: " before a line. */
const MARK = /^[\s>*•–-]*(?:q(?:uestion)?\s*\d*\s*[:.)]\s*)?(?:\(?\d{1,2}[.):]\s*)?[*_\s]*/i;
const ANSWER = /^[*_\s]*(?:a(?:ns(?:wer)?)?\s*[:.)-]|[-–—:→>]+)?\s*/i;

/** Shared questions the app no longer asks. A client may still be answering a message sent before 29 December 2026. */
const RETIRED = [
  "Does showing up in Google search matter to you, and will you want support after launch?",
  "Who are your ideal customers, and do you need full ownership of the final files?",
  "Which pages does the store need, and will you want support after launch?",
  "How many rounds of changes would you expect, and do you need to own the source files?",
  "Will you want support after launch, and do you need to own the source files?",
  "Do orders need tax invoices, for example with GST, and who will keep the stock up to date?",
  "Can customers buy without an account, and how will you decide the store is finished?",
  "Which existing tools should the app connect to, and do you have Apple and Google developer accounts?",
  "Who will update the app's content, and do you already have a logo and brand colours?",
  "What will you provide yourselves, and how will you decide the work is finished?",
];

const FIXED = [
  ...Object.values(CHECKLISTS).flatMap((fields) => fields.map((f) => f.question)),
  ...PAIR_TEXTS,
  ...RETIRED,
];
/** The greeting, group titles and sign-off of "Copy as message". */
const FRAME = (["friendly", "formal"] as const).flatMap((tone) =>
  questionsToMessage(([1, 2, 3] as const).map((priority) => ({ id: `q${priority}`, priority, text: "-", resolves: [] })), tone)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 14 && !/^\d/.test(l)),
);

/** `asked`: the questions on screen, which may name what this client said. */
export function withoutOurQuestions(reply: string, asked: string[]): string {
  const ours = [...asked, ...FIXED, ...FRAME].map(level).sort((a, b) => b.length - a.length);
  const read = (quoted: boolean) => reply.split("\n").flatMap((line) => {
    const mark = line.match(MARK)![0].length;
    const body = level(line.slice(mark));
    const q = ours.find((o) => body.startsWith(o));
    if (q) {
      // "Which pages? Home and shop": the answer on the same line stays.
      const rest = line.slice(mark + q.length);
      const answer = rest.slice(rest.match(ANSWER)![0].length).trim();
      return answer ? [answer] : [];
    }
    // Any other line that an email program quoted belongs to an earlier message.
    return !quoted && /^\s*>/.test(line) ? [] : [line];
  });
  const lines = read(false);
  // Unless there is nothing else: then the user pasted a forwarded message.
  const left = (lines.some((l) => l.trim()) ? lines : read(true)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return left === reply.trim() ? reply : left;
}
