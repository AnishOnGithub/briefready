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

export const PROJECT_TYPES = ["website", "online_store", "mobile_app", "web_app", "design_branding", "content", "other"] as const;
export const ProjectTypeSchema = z.enum(PROJECT_TYPES);

export const ModeSchema = z.enum(["full", "rules_only"]);
/** Why a review was made without AI. "busy" and "unavailable" may work on a retry. */
export const FallbackSchema = z.enum(["not_configured", "region", "busy", "unavailable"]);
export const SourceSchema = z.enum(["rules", "model", "checklist", "user"]);
/** Which text the model quotes. */
export const ModelOriginSchema = z.enum(["request", "reply"]);
/** "later": a client message that came after the brief was agreed. */
export const OriginSchema = z.enum(["request", "reply", "later"]);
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

/** A point from the user's own checklist carries its name and question, so a saved review does not depend on the list. */
export const OwnTopicSchema = z.object({ name: z.string().min(1).max(80), question: z.string().min(1).max(170), blocks: z.boolean() });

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
  own: OwnTopicSchema.optional(),
  /** Set by code: the client handles this topic, or does not need it (lib/client-owned.ts). */
  owned: z.object({ topic: z.string().max(40), by: z.enum(["client", "not_needed"]) }).optional(),
  /** Feature found by rule ("booking", "payments"): part of the point's stable id. */
  feature: z.string().max(40).optional(),
  /** Set by code: the point only reports a vague word. Worth asking about, but it does not block pricing alone. */
  vague: z.boolean().optional(),
  /** The message the quote comes from, when the source is a conversation. */
  messageId: z.string().max(12).optional(),
  /** What earlier messages said about the same single-answer topic, oldest first. */
  history: z.array(z.object({ quote: z.string().max(400), messageId: z.string().max(12).optional() })).max(20).optional(),
  check: CheckSchema.optional(),
  /** Set in the browser when the user says a flagged point is right. */
  checkDone: z.boolean().optional(),
  /** Set in the browser when the client's last merged reply changed this point. */
  updated: z.boolean().optional(),
});

/** What is remembered about a point the user deleted, so a new analysis does not bring it back. */
export const DeletedPointSchema = ReviewItemSchema.pick({ id: true, category: true, checklistField: true, quote: true, origin: true });

export const ClientQuestionSchema = z.object({
  id: z.string().min(1).max(64),
  priority: PrioritySchema,
  text: z.string().trim().min(1).max(300),
  resolves: z.array(z.string()).max(20),
});

/** Something clients often assume is included, suggested by the AI. Never a fact about the project. */
export const ScopeSuggestionSchema = z.object({ text: z.string().trim().min(1).max(120), reason: z.string().trim().min(1).max(200) });
/** What the user decided about one of them. "Included" is a point of its own, so it is not kept here. */
export const ExclusionDecisionSchema = z.object({ id: z.string().min(1).max(40), status: z.enum(["out", "dismissed"]) });

export const VagueTermSchema = z.object({
  term: z.string().min(1),
  span: SpanSchema,
  why: z.string().min(1),
});

/* ------------------------------------------------------------------ */
/* Conversations                                                        */
/* ------------------------------------------------------------------ */

export const MAX_THREAD_CHARS = 20_000;
export const MAX_MESSAGES = 40;

export const MessageSchema = z.object({
  id: z.string().min(1).max(12),
  author: z.enum(["client", "me"]),
  timestamp: z.string().max(60).optional(),
  text: z.string().max(MAX_THREAD_CHARS),
});

export const ScopeAlertSchema = z.object({
  id: z.string().max(80),
  type: z.enum(["added", "changed", "removed"]),
  what: z.enum(["feature", "deadline", "budget", "pages", "platforms"]),
  messageId: z.string().max(12),
  quote: z.string().max(400),
  span: SpanSchema,
  before: z.string().max(400).optional(),
  after: z.string().max(400).optional(),
  /** What it means for the quote or the plan, in one line. */
  effect: z.string().max(200),
  /** "Maybe", "if possible": raised, not decided. */
  hedged: z.boolean().optional(),
  /** The agreed point it changes or removes. */
  itemId: z.string().max(64).optional(),
  feature: z.string().max(40).optional(),
  status: z.enum(["open", "accepted", "dismissed"]),
});

export const VersionItemSchema = ReviewItemSchema.pick({ id: true, category: true, text: true, quote: true, checklistField: true });
export const BriefVersionSchema = z.object({ v: z.number().int().positive(), at: z.number(), items: z.array(VersionItemSchema).max(200) });

/** Far more than a reader could use; a very wordy text stops here instead of failing. */
export const MAX_VAGUE_TERMS = 200;
export const MAX_ITEMS = 120;

export const AnalysisResultSchema = z.object({
  projectType: ProjectTypeSchema,
  summary: z.string().max(600),
  items: z.array(ReviewItemSchema).max(MAX_ITEMS),
  questions: z.array(ClientQuestionSchema).max(8),
  vagueTerms: z.array(VagueTermSchema).max(MAX_VAGUE_TERMS),
  suggestions: z.array(ScopeSuggestionSchema).max(3).optional(),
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

export const AnalyzeRequestSchema = z
  .object({
    text: z.string({ error: "Please paste a project request." }).default(""),
    /** A conversation, instead of `text`. */
    messages: z.array(MessageSchema).max(MAX_MESSAGES, { message: `Please keep the conversation under ${MAX_MESSAGES} messages.` }).optional(),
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
  })
  .superRefine((r, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (r.messages) {
      if (!r.messages.some((m) => m.author === "client" && m.text.trim())) fail("The conversation has no message from the client.");
      if (r.messages.reduce((n, m) => n + m.text.length, 0) > MAX_THREAD_CHARS) fail(`The conversation is too long. Please keep it under ${MAX_THREAD_CHARS.toLocaleString("en-GB")} characters.`);
    } else if (!r.text.trim()) fail("Please paste a project request.");
    else if (r.text.length > MAX_REQUEST_CHARS) fail(`The request is too long. Please keep it under ${MAX_REQUEST_CHARS.toLocaleString("en-GB")} characters.`);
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
  from: ModelOriginSchema.describe("Which text the quote comes from: the original request or the client's reply"),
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
  // Optional, so that an answer without it is still a good review.
  notIncluded: z
    .array(z.object({ text: z.string().describe("Short singular noun phrase, at most 8 words"), reason: z.string().describe("Why it is worth settling, one line") }))
    .optional()
    .describe("Up to 3 things such clients often assume are included, that the text does not mention"),
});

/* Session state persisted in sessionStorage (validated on load). */
export const SessionStateSchema = z.object({
  v: z.literal(1),
  text: z.string().max(MAX_REQUEST_CHARS * 2),
  /** What the user is working on: one message, or a conversation. */
  inputMode: z.enum(["single", "conversation"]).optional(),
  /** The pasted conversation, and its messages as the user corrected them. */
  threadRaw: z.string().max(MAX_THREAD_CHARS * 3).optional(),
  messages: z.array(MessageSchema.extend({ name: z.string().max(80).optional() })).max(400).optional(),
  /** The messages that were analysed. Set only when the review is of a conversation. */
  analysedMessages: z.array(MessageSchema).max(MAX_MESSAGES).optional(),
  /** Messages that arrived after the brief was agreed. */
  later: z.array(MessageSchema).max(200).optional(),
  versions: z.array(BriefVersionSchema).max(50).optional(),
  alerts: z.array(ScopeAlertSchema).max(400).optional(),
  /** The exact text that was analysed (after optional redaction). Highlights point into it. */
  analysedText: z.string().max(MAX_THREAD_CHARS * 2).optional(),
  reply: z.string().max(MAX_REQUEST_CHARS * 2).optional(),
  analysedReply: z.string().max(MAX_REQUEST_CHARS * 2).optional(),
  result: AnalysisResultSchema.nullable(),
  items: z.array(ReviewItemSchema).max(200),
  projectType: ProjectTypeSchema.optional(),
  redact: z.boolean().optional(),
  deleted: z.array(DeletedPointSchema).max(200).optional(),
  exclusions: z.array(ExclusionDecisionSchema).max(60).optional(),
  /** For the header of an exported brief. */
  clientName: z.string().max(80).optional(),
  /** Its place among the reviews kept on this device. Empty: the user deleted it there, so it is not kept again. */
  reviewId: z.string().max(40).optional(),
});
