import type { z } from "zod";
import type {
  AnalysisResultSchema,
  AnalyzeRequestSchema,
  BriefVersionSchema,
  CategorySchema,
  CheckSchema,
  ClientQuestionSchema,
  DeletedPointSchema,
  ExclusionDecisionSchema,
  FallbackSchema,
  LabelSchema,
  MessageSchema,
  ModeSchema,
  ModelItemSchema,
  ModelOutputSchema,
  ModelQuestionSchema,
  ProjectTypeSchema,
  ReviewItemSchema,
  ScopeAlertSchema,
  ScopeSuggestionSchema,
  SessionStateSchema,
  SpanSchema,
  VagueTermSchema,
  VersionItemSchema,
} from "./schemas";

export type Label = z.infer<typeof LabelSchema>;
export type Category = z.infer<typeof CategorySchema>;
export type ProjectType = z.infer<typeof ProjectTypeSchema>;
export type Fallback = z.infer<typeof FallbackSchema>;
export type Mode = z.infer<typeof ModeSchema>;
export type Priority = 1 | 2 | 3;
export type Span = z.infer<typeof SpanSchema>;
export type Check = z.infer<typeof CheckSchema>;
export type ReviewItem = z.infer<typeof ReviewItemSchema>;
export type DeletedPoint = z.infer<typeof DeletedPointSchema>;
export type ClientQuestion = z.infer<typeof ClientQuestionSchema>;
export type VagueTerm = z.infer<typeof VagueTermSchema>;
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;
export type ModelItem = z.infer<typeof ModelItemSchema>;
export type ModelQuestion = z.infer<typeof ModelQuestionSchema>;
export type ModelOutput = z.infer<typeof ModelOutputSchema>;
export type SessionState = z.infer<typeof SessionStateSchema>;

export type ScopeSuggestion = z.infer<typeof ScopeSuggestionSchema>;
export type ExclusionDecision = z.infer<typeof ExclusionDecisionSchema>;
export type Message = z.infer<typeof MessageSchema>;
export type ScopeAlert = z.infer<typeof ScopeAlertSchema>;
export type VersionItem = z.infer<typeof VersionItemSchema>;
export type BriefVersion = z.infer<typeof BriefVersionSchema>;

/** Where a client message sits in the joined text of a conversation. */
export interface MessageRange {
  id: string;
  start: number;
  end: number;
}

/** The texts quotes can point into. */
export interface Sources {
  request: string;
  /** Set when the request is a conversation: a quote must lie within one message. */
  ranges?: MessageRange[];
  reply?: string;
}
