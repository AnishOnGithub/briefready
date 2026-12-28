import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { parseThread, threadSource } from "../lib/thread";
import type { Message } from "../lib/types";
import { LabelSchema, ProjectTypeSchema } from "../lib/schemas";

export const FIXTURES_DIR = path.resolve("tests/fixtures");
/** All fixtures are read as if today were this day, so relative dates never change the results. */
export const REF_TIME = Date.parse("2026-12-21T12:00:00Z");

const BudgetSchema = z.strictObject({ currency: z.string().nullable(), min: z.number().optional(), max: z.number().optional(), approx: z.boolean() });

/** One labelled request. The labelling rules are in tests/fixtures/README.md. */
export const FixtureSchema = z.strictObject({
  id: z.string(),
  source: z.enum(["written", "real-anonymised"]),
  description: z.string(),
  redact: z.boolean().optional(),
  holdout: z.boolean().optional(),
  projectType: ProjectTypeSchema,
  /** The text is a chat export, and this is the freelancer's name in it. It is read as a conversation, like in the app. */
  me: z.string().optional(),
  text: z.string(),
  expected: z.array(z.strictObject({ fieldKey: z.string(), label: LabelSchema, quote: z.string().optional(), budget: BudgetSchema.optional(), date: z.string().optional() })),
  features: z.array(z.strictObject({ quote: z.string(), label: z.enum(["confirmed", "unclear"]) })),
  notScored: z.array(z.string()).optional(),
});
export type Fixture = z.infer<typeof FixtureSchema>;

const ChangeSchema = z.strictObject({
  type: z.enum(["added", "changed", "removed"]),
  what: z.enum(["feature", "deadline", "budget", "pages", "platforms"]),
  /** Position of the client message that says it, counting from 0. */
  message: z.number(),
  quote: z.string(),
  hedged: z.boolean().optional(),
  before: z.string().optional(),
  after: z.string().optional(),
});
export const ThreadFixtureSchema = z.strictObject({
  id: z.string(),
  source: z.enum(["written", "real-anonymised"]),
  description: z.string(),
  /** Written after the scope rules, to test them on conversations they were not made for. */
  /** When it was written: a miss a user reported, before the rules for "could we also add", or after them and never fixed; "hinglish" before the rules for "X ki zarurat nahi". */
  batch: z.enum(["reported", "asked", "fresh", "hinglish"]).optional(),
  holdout: z.boolean().optional(),
  projectType: ProjectTypeSchema,
  /** The freelancer's name in the export, as the user would pick it. */
  me: z.string().optional(),
  text: z.string(),
  expected: z.strictObject({
    authors: z.array(z.enum(["client", "me"])),
    /** The brief is agreed after this many messages; the rest arrive later. 0 when nothing is agreed. */
    agreeAfter: z.number(),
    changes: z.array(ChangeSchema),
  }),
});
export type ThreadFixture = z.infer<typeof ThreadFixtureSchema>;

/** The messages of a request that is a conversation. */
export const messagesOf = (f: Pick<Fixture, "text" | "me">): Message[] | undefined => (f.me ? parseThread(f.text, f.me).messages.map(({ id, author, timestamp, text }) => ({ id, author, timestamp, text })) : undefined);
/** What the review reads and quotes from. */
export const readText = (f: Pick<Fixture, "text" | "me">) => (f.me ? threadSource(messagesOf(f)!).text : f.text);

function readAll<T>(dir: string, schema: z.ZodType<T>): T[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const parsed = schema.safeParse(JSON.parse(readFileSync(path.join(dir, f), "utf8")));
      if (!parsed.success) throw new Error(`${f}: ${z.prettifyError(parsed.error)}`);
      return parsed.data;
    });
}

export const loadFixtures = (): Fixture[] => [...readAll(path.join(FIXTURES_DIR, "requests"), FixtureSchema), ...readAll(path.join(FIXTURES_DIR, "requests/online-store"), FixtureSchema), ...readAll(path.join(FIXTURES_DIR, "requests/real"), FixtureSchema)];
export const loadThreads = (): ThreadFixture[] => readAll(path.join(FIXTURES_DIR, "threads"), ThreadFixtureSchema);
