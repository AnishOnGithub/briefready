import type { Category, VagueTerm } from "./types";

/**
 * A small, hand-curated lexicon of words that sound like requirements but settle nothing.
 * Each group explains *why* the word is vague and how to ask about it.
 * {t} is replaced with the matched word as written.
 */
interface VagueGroup {
  id: string;
  category: Category;
  terms: string[];
  why: string;
  /** Client-friendly question, at most ~20 words. */
  ask: string;
}

export const VAGUE_GROUPS: VagueGroup[] = [
  {
    id: "speed",
    category: "timeline",
    terms: [
      "quickly",
      "quick",
      "asap",
      "as soon as possible",
      "soon",
      "urgent",
      "urgently",
      "fast turnaround",
      "right away",
      "in a few weeks",
      "shortly",
      "rush",
    ],
    why: "'{t}' has no date",
    ask: "When you say “{t}”, what date do you need it finished by?",
  },
  {
    id: "style",
    category: "constraints",
    terms: [
      "modern",
      "clean",
      "professional",
      "premium",
      "friendly",
      "sleek",
      "nice",
      "beautiful",
      "stylish",
      "fresh",
      "elegant",
      "eye-catching",
      "minimal",
      "minimalist",
      "fun",
      "cool",
      "trendy",
      "high-end",
      "luxury",
    ],
    why: "'{t}' is a taste, not a spec: no reference given",
    ask: "Could you share two or three examples that feel “{t}” to you?",
  },
  {
    id: "quality",
    category: "acceptance",
    terms: [
      "work well",
      "user-friendly",
      "user friendly",
      "easy to use",
      "intuitive",
      "seamless",
      "robust",
      "scalable",
      "fast",
      "high quality",
      "best",
      "world-class",
      "simple",
      "secure",
      "smooth",
    ],
    why: "'{t}' has no measurable test",
    ask: "When you say “{t}”, what would you check before signing off?",
  },
  {
    id: "quantity",
    category: "deliverables",
    terms: ["a few", "some", "several", "various", "a couple of", "a number of", "lots of", "many", "etc", "and so on", "and more"],
    why: "'{t}' gives no number",
    ask: "You mentioned “{t}”: how many exactly, and which ones?",
  },
  {
    id: "hedge",
    category: "features",
    terms: [
      "maybe",
      "perhaps",
      "possibly",
      "probably",
      "might",
      "ideally",
      "somehow",
      "if possible",
      "nice to have",
      "could also",
      "or something",
      "something like",
    ],
    why: "'{t}' leaves it undecided whether this is in scope",
    ask: "Is the part you marked “{t}” definitely in scope for this project?",
  },
  {
    id: "money",
    category: "budget",
    terms: ["affordable", "cheap", "reasonable", "low cost", "low-cost", "not too expensive", "flexible budget", "budget is flexible", "budget flexible", "money is no object", "competitive"],
    why: "'{t}' gives no figure",
    ask: "Do you have a budget range in mind, rather than “{t}”?",
  },
  {
    id: "approx",
    category: "budget",
    terms: ["around", "roughly", "approximately", "about", "ish", "give or take"],
    why: "'{t}' makes the figure approximate",
    ask: "Is the figure you gave a firm limit or a rough guide?",
  },
];

/** Words in the "approx" group only count when a number follows (e.g. "around £15,000", not "about us"). */
const NEEDS_NUMBER_AFTER = new Set(["around", "roughly", "approximately", "about", "give or take"]);
const NEEDS_NUMBER_BEFORE = new Set(["ish"]);

export interface VagueHit extends VagueTerm {
  groupId: string;
  category: Category;
  ask: string;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const fill = (tpl: string, term: string) => tpl.replaceAll("{t}", term);

const COMPILED = VAGUE_GROUPS.flatMap((g) =>
  g.terms.map((term) => ({
    group: g,
    term,
    // Allow any whitespace inside multi-word terms; word boundaries on both ends.
    re: new RegExp(`(?<![\\w-])${term.split(/\s+/).map(escapeRegExp).join("\\s+")}(?![\\w-])`, "gi"),
  })),
).sort((a, b) => b.term.length - a.term.length); // longest first so "as soon as possible" wins over "soon"

/** Greeting / sign-off lines ("Best,", "Best wishes, Tom", "Cheers!") are not requirements. */
const SIGN_OFF_LINE = /^(best|best wishes|best regards|all the best|kind regards|regards|cheers|thanks|many thanks|hi|hello|hey)\b[\s,!.]*([A-Z][\w'-]*\s*){0,2}$/i;

function lineAround(text: string, start: number, end: number): string {
  const ls = text.lastIndexOf("\n", start - 1) + 1;
  const le = text.indexOf("\n", end);
  return text.slice(ls, le === -1 ? text.length : le).trim();
}

/**
 * Find vague terms in the text. Returns non-overlapping hits in reading order,
 * with exact character offsets into the original string.
 */
export function detectVagueTerms(text: string): VagueHit[] {
  const taken: Array<[number, number]> = [];
  const hits: VagueHit[] = [];
  const overlaps = (s: number, e: number) => taken.some(([a, b]) => s < b && e > a);

  for (const { group, term, re } of COMPILED) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (NEEDS_NUMBER_AFTER.has(term) && !/^\s*[£$€]?\s?\d/.test(text.slice(end, end + 6))) continue;
      if (NEEDS_NUMBER_BEFORE.has(term) && !/\d\s*-?\s*$/.test(text.slice(Math.max(0, start - 6), start))) continue;
      if (overlaps(start, end)) continue;
      if (group.id === "speed" && /\b(no|not|isn'?t|without)\s+(an?\s+|in a\s+)?$/i.test(text.slice(Math.max(0, start - 14), start))) continue; // "No rush"
      if (SIGN_OFF_LINE.test(lineAround(text, start, end))) continue;
      taken.push([start, end]);
      const asWritten = m[0];
      hits.push({
        term: asWritten,
        span: { start, end },
        why: fill(group.why, asWritten.toLowerCase()),
        groupId: group.id,
        category: group.category,
        ask: fill(group.ask, asWritten.toLowerCase()),
      });
    }
  }
  return hits.sort((a, b) => a.span.start - b.span.start);
}
