import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { analyze } from "../lib/analyze";
import { briefToText, buildBrief } from "../lib/brief";
import { buildExclusions } from "../lib/exclusions";
import { FIXTURES_DIR, REF_TIME } from "./fixtures";

/** Requests where the client says who handles a topic, or that it is not needed, next to requests that only name it. */
const TopicSchema = z.strictObject({
  field: z.string(),
  /** The name of the topic, as a "Not included" line must contain it. */
  word: z.string(),
  label: z.enum(["confirmed", "unclear"]),
  value: z.enum(["client", "not_needed"]).optional(),
  quote: z.string(),
});
const OwnedFixtureSchema = z.strictObject({ id: z.string(), lang: z.enum(["en", "hinglish"]), text: z.string(), topics: z.array(TopicSchema) });
export type OwnedFixture = z.infer<typeof OwnedFixtureSchema>;
export const loadOwned = (): OwnedFixture[] => z.array(OwnedFixtureSchema).parse(JSON.parse(readFileSync(path.join(FIXTURES_DIR, "client-owned/requests.json"), "utf8")));

export const VALUE = { client: "Handled by the client", not_needed: "Not needed" };

export interface OwnedScore {
  id: string;
  lang: OwnedFixture["lang"];
  word: string;
  settled: boolean;
  /** Right label; for a settled topic also the right value and the client's words as its quote. */
  labelOk: boolean;
  /** A settled topic stands under "Out of scope" as Not included; one that is only named does not. */
  outOk: boolean;
  /** A question is still asked about the topic. For one that is only named, that depends on the room among 8 questions. */
  asked: boolean;
}
/** Confirmed points of these requests whose quote is not at the place it claims. Must be 0. */
export interface OwnedRun {
  scores: OwnedScore[];
  ungrounded: number;
}

export async function scoreOwned(f: OwnedFixture): Promise<OwnedRun> {
  const r = await analyze({ text: f.text }, { provider: null, now: () => REF_TIME });
  const out = briefToText(buildBrief(r.items, r.projectType, buildExclusions({ type: r.projectType, text: f.text, items: r.items })), "plain")
    .split("\n")
    .filter((l) => l.startsWith("- Not included:"));
  return {
    ungrounded: r.items.filter((i) => i.label === "confirmed" && !(i.quoteVerified && i.span && f.text.slice(i.span.start, i.span.end) === i.quote)).length,
    scores: f.topics.map((t) => {
      const points = r.items.filter((i) => i.checklistField === t.field);
      const settled = t.label === "confirmed";
      const right = points.some((i) => i.label === t.label && (!t.value || (i.text.endsWith(VALUE[t.value]) && i.quote === t.quote)));
      return {
        id: f.id,
        lang: f.lang,
        word: t.word,
        settled,
        labelOk: right && points.every((i) => i.label === t.label),
        outOk: out.some((l) => l.toLowerCase().includes(t.word.toLowerCase())) === settled,
        asked: r.questions.some((q) => q.resolves.some((id) => points.some((p) => p.id === id))),
      };
    }),
  };
}
