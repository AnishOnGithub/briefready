import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Enums                                                                */
/* ------------------------------------------------------------------ */

export const LABELS = ["confirmed", "unclear", "missing"] as const;
export const LabelSchema = z.enum(LABELS);

export const CATEGORIES = [
  "deliverables",
  "features",
  "content_responsibilities",
  "timeline",
  "budget",
  "technical",
  "acceptance",
  "constraints",
] as const;
export const CategorySchema = z.enum(CATEGORIES);

export const PROJECT_TYPES = ["website", "mobile_app", "web_app", "design_branding", "content", "other"] as const;
export const ProjectTypeSchema = z.enum(PROJECT_TYPES);

export const ModeSchema = z.enum(["full", "rules_only"]);
/** Why a review was made without AI. "busy" and "unavailable" may work on a retry. */
export const FallbackSchema = z.enum(["not_configured", "region", "busy", "unavailable"]);
export const SourceSchema = z.enum(["rules", "model", "checklist", "user"]);
export const OriginSchema = z.enum(["request", "reply"]);
export const PrioritySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);

export const MAX_REQUEST_CHARS = 8000;

/* ------------------------------------------------------------------ */
/* Core data model (client state + API response)                       */
/* ------------------------------------------------------------------ */

export const SpanSchema = z
  .object({ start: z.number().int().nonnegative(), end: z.number().int().nonnegative() })
  .refine((s) => s.end > s.start, { message: "span.end must be after span.start" });

/** Why a person should look at a point first. Set by code, see lib/confidence.ts. */
export const CheckSchema = z.object({
  kind: z.enum(["hedged", "missed", "disagree", "loose_quote", "contradiction"]),
  why: z.string().max(300),
});

export const ReviewItemSchema = z.object({
  id: z.string().min(1).max(64),
  category: CategorySchema,
  label: LabelSchema,
  text: z.string().trim().min(1).max(400),
  /** Exact phrase from the request (or the client's reply). Required for model confirmed/unclear items. */
  quote: z.string().max(400).optional(),
  /** Character offsets in the source text, set by the quote check, never by the model. */
  span: SpanSchema.optional(),
  /** Why it is unclear, or what decision is not settled. */
  reason: z.string().max(300).optional(),
  /** Set by code: true = quote found in the source text, false = not found. */
  quoteVerified: z.boolean().optional(),
  /** Set by code when a model item was downgraded because its quote was not found. */
  downgraded: z.boolean().optional(),
  source: SourceSchema,
  /** Which text the quote comes from. Defaults to the original request. */
  origin: OriginSchema.optional(),
  /** Set in the browser when the user first changes an analysed point: what it was before. */
  changedFrom: z.object({ label: LabelSchema, text: z.string().max(400) }).optional(),
  /** The project-type checklist field this item covers, if any. */
  checklistField: z.string().max(64).optional(),
  /** Feature found by rule ("booking", "payments"): part of the point's stable id. */
  feature: z.string().max(40).optional(),
  /** Set by code: the point only reports a vague word. Worth asking about, but it does not block pricing alone. */
  vague: z.boolean().optional(),
  check: CheckSchema.optional(),
  /** Set in the browser when the user says a flagged point is right. */
  checkDone: z.boolean().optional(),
});

/** What is remembered about a point the user deleted, so a new analysis does not bring it back. */
export const DeletedPointSchema = ReviewItemSchema.pick({ id: true, category: true, checklistField: true, quote: true, origin: true });

export const ClientQuestionSchema = z.object({
  id: z.string().min(1).max(64),
  priority: PrioritySchema,
  text: z.string().trim().min(1).max(300),
  resolves: z.array(z.string()).max(20),
});

export const VagueTermSchema = z.object({
  term: z.string().min(1),
  span: SpanSchema,
  why: z.string().min(1),
});

export const AnalysisResultSchema = z.object({
  projectType: ProjectTypeSchema,
  summary: z.string().max(600),
  items: z.array(ReviewItemSchema).max(120),
  questions: z.array(ClientQuestionSchema).max(8),
  vagueTerms: z.array(VagueTermSchema).max(200),
  meta: z.object({
    mode: ModeSchema,
    model: z.string().optional(),
    verifiedQuotes: z.number().int().nonnegative(),
    totalQuotes: z.number().int().nonnegative(),
    ms: z.number().nonnegative(),
    fallback: FallbackSchema.optional(),
    /** Calm, human explanation of a fallback, shown as a banner. */
    notice: z.string().max(300).optional(),
    /** True when emails/phone numbers were masked before analysis. */
    redacted: z.boolean().optional(),
  }),
});

/* ------------------------------------------------------------------ */
/* API boundary                                                        */
/* ------------------------------------------------------------------ */

export const AnalyzeRequestSchema = z.object({
  text: z
    .string({ error: "Please paste a project request." })
    .refine((t) => t.trim().length > 0, { message: "Please paste a project request." })
    .refine((t) => t.length <= MAX_REQUEST_CHARS, {
      message: `The request is too long. Please keep it under ${MAX_REQUEST_CHARS.toLocaleString("en-GB")} characters.`,
    }),
  /** The client's reply to our questions (extra: merge the client's reply). */
  reply: z
    .string()
    .max(MAX_REQUEST_CHARS, {
      message: `The reply is too long. Please keep it under ${MAX_REQUEST_CHARS.toLocaleString("en-GB")} characters.`,
    })
    .optional(),
  /** User override of the detected project type. */
  projectType: ProjectTypeSchema.optional(),
  /** Mask emails and phone numbers before the text is sent to the AI. */
  redact: z.boolean().optional(),
});

export const ApiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

/* ------------------------------------------------------------------ */
/* What the model must return (structured output). Kept flat and       */
/* nullable rather than optional so it maps cleanly to JSON Schema.    */
/* The stricter checks happen afterwards in code.                      */
/* ------------------------------------------------------------------ */

export const ModelItemSchema = z.object({
  ref: z.string().describe("Short unique id for this item, e.g. i1, i2"),
  category: CategorySchema,
  label: LabelSchema,
  text: z.string().describe("The requirement or open decision, in plain words"),
  quote: z
    .string()
    .nullable()
    .describe("Exact phrase copied character for character from the source text. Null for missing items."),
  reason: z
    .string()
    .nullable()
    .describe("Unclear: why, in one line. Missing: which decision is not settled. Null for confirmed."),
  checklistField: z.string().nullable().describe("Key of the checklist field this item covers, or null"),
  from: OriginSchema.describe("Which text the quote comes from: the original request or the client's reply"),
});

export const ModelQuestionSchema = z.object({
  priority: PrioritySchema.describe("1 = needed to quote, 2 = needed to start, 3 = nice to know"),
  text: z.string().describe("One short, polite, plain-language question, at most 20 words"),
  resolves: z.array(z.string()).describe("refs of the items this question resolves"),
});

export const ModelOutputSchema = z.object({
  projectType: ProjectTypeSchema,
  summary: z.string().describe("One neutral sentence built only from confirmed facts"),
  items: z.array(ModelItemSchema),
  questions: z.array(ModelQuestionSchema),
});

/* Session state persisted in sessionStorage (validated on load). */
export const SessionStateSchema = z.object({
  v: z.literal(1),
  text: z.string().max(MAX_REQUEST_CHARS * 2),
  /** The exact text that was analysed (after optional redaction). Highlights point into it. */
  analysedText: z.string().max(MAX_REQUEST_CHARS * 2).optional(),
  reply: z.string().max(MAX_REQUEST_CHARS * 2).optional(),
  analysedReply: z.string().max(MAX_REQUEST_CHARS * 2).optional(),
  result: AnalysisResultSchema.nullable(),
  items: z.array(ReviewItemSchema).max(200),
  projectType: ProjectTypeSchema.optional(),
  redact: z.boolean().optional(),
  deleted: z.array(DeletedPointSchema).max(200).optional(),
});
