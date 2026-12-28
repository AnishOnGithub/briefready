"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { postAnalyze, type UiError } from "./api-client";
import { buildBrief, buildChecklist } from "./brief";
import { carryOver, fillField, dismissedFields, removePoint, isSameRequest, toDeleted } from "./carry-over";
import { agreedOut, buildExclusions, includedPoint } from "./exclusions";
import { isProjectRequest } from "./is-request";
import { mergeChecklist } from "./merge";
import { withoutOurQuestions } from "./our-words";
import { joinReplies } from "./timeline";
import { matchAnswers, withAnswers } from "./answers";
import { mergeOwn, ownStore } from "./own-checklist";
import { buildResult, runRules } from "./pipeline";
import { buildQuestions, isOpen } from "./questions";
import { verifyQuotes } from "./quote-check";
import type { ReviewPlan } from "./plans";
import { computeReadiness } from "./readiness";
import { redact as redactText } from "./redact";
import { newReviewId } from "./saved-reviews";
import { MAX_REQUEST_CHARS, MAX_THREAD_CHARS, SessionStateSchema } from "./schemas";
import { scopeRisk } from "./risk";
import { applyAlert, detectChanges, isRepeat } from "./scope";
import { messageNumber, parseThread, threadProblem, threadSource, type ParsedMessage } from "./thread";
import { newVersion, sameAsLast } from "./versions";
import { detectVagueTerms } from "./vague-terms";
import type { AnalysisResult, BriefVersion, Category, DeletedPoint, ExclusionDecision, Label, Message, ProjectType, ReviewItem, ScopeAlert, SessionState } from "./types";

export const STEPS = ["Checking vague wording", "Extracting requirements", "Verifying quotes", "Building brief"] as const;

export type Status =
  | { kind: "idle" }
  | { kind: "loading"; step: number; purpose: Purpose }
  | { kind: "error"; error: UiError; purpose: Purpose }
  | { kind: "done" };

export interface ReplyDiff {
  resolved: string[];
  stillOpen: number;
}

const STORAGE_KEY = "briefready:v1";

function readSession(): SessionState | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = SessionStateSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
    sessionStorage.removeItem(STORAGE_KEY); // stale or tampered: start fresh
  } catch {
    /* storage unavailable or corrupt */
  }
  return null;
}
/** Everything one analysis reads. */
interface Job {
  text: string;
  messages?: Message[];
  reply?: string;
  projectType?: ProjectType;
}
export type InputMode = "single" | "conversation";
type Purpose = "analyse" | "merge" | "again";

interface Options {
  /** What the user chose for new reviews. */
  plan: ReviewPlan;
  /** Today's AI reviews are used up: a new request gets the quick check. */
  limitReached: boolean;
  /** A new request got its AI review. Re-checking the same request is not counted. */
  onAiReview: () => void;
  /** Start from this instead of the saved session, and save nothing. */
  seed?: SessionState;
}

/** The text being analysed, and the rules' own points. */
export interface Preview {
  text: string;
  messages?: Message[];
  items: ReviewItem[];
  /** The review will be made of these alone. */
  quick: boolean;
}
const NONE: string[] = [];

const tick = () => new Promise((r) => setTimeout(r, 0));
let userCounter = 0;

/** What is in the request box before React takes the page over. It would be wiped otherwise. */
const typedEarly = () => (typeof document === "undefined" ? "" : ((document.getElementById("request") as HTMLTextAreaElement | null)?.value ?? ""));

export function useBriefReady({ plan, limitReached, onAiReview, seed }: Options) {
  const [text, setText] = useState("");
  const [inputMode, setInputMode] = useState<InputMode>("single");
  const [threadRaw, setThreadRawState] = useState("");
  const [messages, setMessages] = useState<ParsedMessage[]>([]);
  /** The messages behind the review. Undefined when it is of a single message. */
  const [analysedMessages, setAnalysedMessages] = useState<Message[] | undefined>(undefined);
  const [later, setLater] = useState<Message[]>([]);
  const [versions, setVersions] = useState<BriefVersion[]>([]);
  const [alerts, setAlerts] = useState<ScopeAlert[]>([]);
  /** What the user decided about the things a client may assume are included. */
  const [decisions, setDecisions] = useState<ExclusionDecision[]>([]);
  /** Masking is on unless the user turns it off. */
  const [redact, setRedact] = useState(true);
  const [reply, setReply] = useState("");
  const [analysedText, setAnalysedText] = useState("");
  const [analysedReply, setAnalysedReply] = useState<string | undefined>(undefined);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [projectType, setProjectTypeState] = useState<ProjectType>("other");
  /** Points the user deleted: a new analysis must not bring them back. */
  const [deleted, setDeleted] = useState<DeletedPoint[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [activeId, setActiveId] = useState<string | null>(null);
  /** What the rules found in the text being read, shown while the AI is still at it. */
  const [preview, setPreview] = useState<Preview | null>(null);
  /** The messages checked against the agreement just now. */
  const [newMessages, setNewMessages] = useState<string[]>(NONE);
  /** How the review on screen came about. The page uses it to show what is new, once. */
  const [arrived, setArrived] = useState<Purpose | null>(null);
  /** The version agreed just now, in this visit. */
  const [justAgreed, setJustAgreed] = useState<number | null>(null);
  const [replyDiff, setReplyDiff] = useState<ReplyDiff | null>(null);
  const [announcement, setAnnouncement] = useState("");
  /** The text that did not look like a project request: the notice stays until it is changed or analysed anyway. */
  const [doubted, setDoubted] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  /** Typed by the user, for the header of an exported brief. */
  const [clientName, setClientName] = useState("");
  /** Which review this is, among those kept on this device. Another client's request gets a new one. */
  const [reviewId, setReviewId] = useState<string | undefined>(undefined);
  const [early] = useState(typedEarly);
  const abortRef = useRef<AbortController | null>(null);
  /** Set at once, unlike state: a second press in the same instant finds it. */
  const busyRef = useRef(false);

  /* ---------- session safety: this tab only ---------- */
  const hydrate = useCallback((saved: SessionState | null) => {
    if (saved) {
      setText(saved.text);
      setRedact(saved.redact ?? true);
      setReply(saved.reply ?? "");
      setAnalysedText(saved.analysedText ?? "");
      setAnalysedReply(saved.analysedReply);
      setResult(saved.result);
      setItems(saved.items);
      setDeleted(saved.deleted ?? []);
      setInputMode(saved.inputMode ?? "single");
      setThreadRawState(saved.threadRaw ?? "");
      setMessages(saved.messages?.length ? saved.messages : saved.threadRaw?.trim() ? parseThread(saved.threadRaw).messages : []);
      setAnalysedMessages(saved.analysedMessages);
      setLater(saved.later ?? []);
      setVersions(saved.versions ?? []);
      setAlerts(saved.alerts ?? []);
      setDecisions(saved.exclusions ?? []);
      setClientName(saved.clientName ?? "");
      setReviewId(saved.reviewId ?? (saved.result ? newReviewId() : undefined));
      if (saved.projectType) setProjectTypeState(saved.projectType);
      if (saved.result) setStatus({ kind: "done" });
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    // sessionStorage only exists in the browser, so it is read once after hydration
    // (reading it during render would mismatch the prerendered HTML).
    const session = seed ?? readSession();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    hydrate(session);
    // Pasted on a slow connection, before the scripts had arrived.
    if (early && !seed && !session?.text && session?.inputMode !== "conversation") setText(early);
  }, [hydrate, seed, early]);

  const saved = useMemo<SessionState>(
    () => ({
      v: 1, redact, analysedText, analysedReply, result, items, projectType, deleted,
      inputMode, messages: threadProblem(messages) ? [] : messages, analysedMessages, later, versions, alerts, exclusions: decisions, reviewId, clientName,
      // Far beyond what can be analysed anyway; without a cap one huge paste would make the whole session unreadable.
      text: text.slice(0, MAX_REQUEST_CHARS * 2), reply: reply.slice(0, MAX_REQUEST_CHARS * 2), threadRaw: threadRaw.slice(0, MAX_THREAD_CHARS * 3),
    }),
    [text, redact, reply, analysedText, analysedReply, result, items, projectType, deleted, inputMode, threadRaw, messages, analysedMessages, later, versions, alerts, decisions, reviewId, clientName],
  );
  useEffect(() => {
    if (!restored || seed) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      /* quota or private mode: state just won't survive a reload */
    }
  }, [restored, seed, saved]);

  /* ---------- derived, live from the edited items ---------- */
  const questions = useMemo(() => buildQuestions(items, projectType, result?.questions ?? []), [items, projectType, result]);
  const exclusions = useMemo(
    () => buildExclusions({ type: projectType, text: `${analysedText}\n${analysedReply ?? ""}`, items, suggestions: result?.suggestions, decisions }),
    [projectType, analysedText, analysedReply, items, result, decisions],
  );
  const agreedNot = useMemo(() => agreedOut(exclusions), [exclusions]);
  const brief = useMemo(() => buildBrief(items, projectType, exclusions), [items, projectType, exclusions]);
  const checklist = useMemo(() => buildChecklist(items), [items]);
  const readiness = useMemo(() => computeReadiness(items, projectType), [items, projectType]);
  const risk = useMemo(() => scopeRisk(`${analysedText}\n${analysedReply ?? ""}`, items, projectType), [analysedText, analysedReply, items, projectType]);
  const liveVague = useMemo(() => detectVagueTerms(text), [text]);
  const agreedNow = useMemo(() => sameAsLast(items, versions, agreedNot), [items, versions, agreedNot]);

  const announce = (its: ReviewItem[]) => {
    const c = its.filter((i) => i.label === "confirmed").length;
    const u = its.filter((i) => i.label === "unclear").length;
    const m = its.filter((i) => i.label === "missing").length;
    setAnnouncement(`Analysis complete: ${c} confirmed, ${u} unclear, ${m} missing.`);
  };

  /** Runs the 4 real steps. Returns the new items, or null on failure. */
  const steps = useCallback(
    async (purpose: Purpose, job: Job, quick: boolean) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setAnnouncement("");
      const sources = { request: job.text, ranges: job.messages && threadSource(job.messages).ranges, reply: job.reply };

      // Step 1: vague wording, checked locally (no network).
      setStatus({ kind: "loading", step: 0, purpose });
      const rules = runRules(job.text);
      const local = (why: { fallback?: "unavailable"; notice?: string } = {}) => buildResult({ sources, rules, mode: "rules_only", override: job.projectType, startedAt: Date.now(), redacted: /\[(?:email|phone) hidden\]/.test(`${job.text}${job.reply ?? ""}`), ...why });
      const byRules = local();
      setPreview({ text: job.text, messages: job.messages, items: byRules.items, quick });
      await tick();

      // Step 2: the server extracts requirements (AI, or the rules when AI is not available).
      // A quick check never leaves the browser: the same rules run here.
      setStatus({ kind: "loading", step: 1, purpose });
      let res: AnalysisResult;
      if (quick) res = byRules;
      else {
        const outcome = await postAnalyze({ text: job.messages ? "" : job.text, messages: job.messages, reply: job.reply, projectType: job.projectType, redact }, { signal: ctrl.signal });
        if (ctrl.signal.aborted && !outcome.ok && outcome.error.kind === "cancelled") {
          setStatus(result ? { kind: "done" } : { kind: "idle" });
          return null;
        }
        if (outcome.ok) {
          res = outcome.result;
        } else if (outcome.error.kind === "invalid_response") {
          // The reply failed validation: fall back to the rule-based review, built here in the browser.
          res = local({ fallback: "unavailable", notice: "The server's reply could not be read, so this is the rule-based review." });
        } else {
          setStatus({ kind: "error", error: outcome.error, purpose });
          return null;
        }
      }

      // Step 3: verify every quote again, here, against the exact text on screen.
      setStatus({ kind: "loading", step: 2, purpose });
      await tick();
      const checked = verifyQuotes(res.items, sources);
      // The guided demo shows the app as everyone gets it.
      if (!seed) checked.items = mergeOwn(checked.items, res.projectType, ownStore.read(), sources);

      // Step 4: build the brief, checklist and questions (derived from items).
      setStatus({ kind: "loading", step: 3, purpose });
      await tick();
      return { res: { ...res, items: checked.items }, items: checked.items };
    },
    [redact, result, seed],
  );
  const run = useCallback(
    async (purpose: Purpose, job: Job, quick: boolean) => {
      busyRef.current = true;
      try {
        return await steps(purpose, job, quick);
      } finally {
        busyRef.current = false;
      }
    },
    [steps],
  );

  const mask = useCallback((t: string) => (redact ? redactText(t).text : t), [redact]);

  const forgetAgreement = () => {
    setLater([]);
    setVersions([]);
    setAlerts([]);
  };

  /** `sure`: the user pressed "Analyse anyway". */
  const analyse = useCallback(async (forceQuick = false, sure = false) => {
    if (busyRef.current) return;
    let job: Job;
    if (inputMode === "conversation") {
      if (messages.length === 0 || threadProblem(messages)) return;
      const sent: Message[] = messages.map(({ id, author, timestamp, text: t }) => ({ id, author, timestamp, text: mask(t) }));
      job = { text: threadSource(sent).text, messages: sent };
    } else {
      if (!text.trim() || text.length > MAX_REQUEST_CHARS) return;
      job = { text: mask(text) };
    }
    // Before any review, of either kind: junk gets a notice, not six Missing points.
    const words = job.messages ? job.messages.filter((m) => m.author === "client").map((m) => m.text).join("\n") : job.text;
    if (!sure && !isProjectRequest(words)) {
      setDoubted(inputMode === "conversation" ? threadRaw : text);
      return;
    }
    setDoubted(null);
    // The user's changes follow the same request through an edit; another client's message starts fresh.
    const same = isSameRequest(analysedText, job.text);
    const out = await run("analyse", job, forceQuick || plan === "quick" || (limitReached && !same));
    if (!out) return;
    if (!same && out.res.meta.mode === "full") onAiReview();
    const next = same ? carryOver({ previous: items, next: out.items, deleted, type: out.res.projectType, request: job.text }) : out.items;
    if (!same) {
      setDeleted([]);
      setDecisions([]);
      setClientName("");
      forgetAgreement();
    }
    if (!same || !reviewId) setReviewId(newReviewId());
    setAnalysedText(job.text);
    setAnalysedMessages(job.messages);
    setAnalysedReply(undefined);
    setReply("");
    setReplyDiff(null);
    setResult(out.res);
    setItems(next);
    setProjectTypeState(out.res.projectType);
    setArrived("analyse");
    setStatus({ kind: "done" });
    announce(next);
  }, [text, inputMode, threadRaw, messages, mask, run, analysedText, items, deleted, plan, limitReached, onAiReview, reviewId]);

  /** The same texts once more, keeping the user's changes and any merged reply. */
  const reanalyse = useCallback(async (forceQuick = false) => {
    if (!analysedText || busyRef.current) return;
    const out = await run("again", { text: analysedText, messages: analysedMessages, reply: analysedReply, projectType }, forceQuick || plan === "quick");
    if (!out) return;
    const next = carryOver({ previous: items, next: out.items, deleted, type: out.res.projectType, request: analysedText, reply: analysedReply });
    setResult(out.res);
    setItems(next);
    setProjectTypeState(out.res.projectType);
    setArrived("again");
    setStatus({ kind: "done" });
    announce(next);
  }, [analysedText, analysedMessages, analysedReply, projectType, run, items, deleted, plan]);

  /** Read a pasted message, or several, as the continuation of what is already there. */
  const readMore = useCallback(
    (raw: string, after: Message[]): ParsedMessage[] => {
      const known = messages.find((m) => m.author === "me")?.name;
      const start = Math.max(0, ...after.map((m) => messageNumber(m.id)));
      return parseThread(raw, known).messages.map((m, i) => ({ ...m, id: `m${start + i + 1}`, text: mask(m.text) }));
    },
    [messages, mask],
  );

  const mergeReply = useCallback(async (forceQuick = false) => {
    const said = withoutOurQuestions(reply, questions.map((q) => q.text));
    if (reply.trim() && !said && !busyRef.current) {
      setStatus({ kind: "error", purpose: "merge", error: { kind: "validation", title: "Only your own questions", message: "This text holds the questions you sent, but no answers. Paste what the client wrote.", retryable: false } });
      return;
    }
    if (!said.trim() || reply.length > MAX_REQUEST_CHARS || !analysedText || busyRef.current) return;
    const prev = items;
    const added = analysedMessages && readMore(said, analysedMessages);
    const all = added && [...analysedMessages, ...added.map(({ id, author, timestamp, text: t }) => ({ id, author, timestamp, text: t }))];
    if (all) {
      const problem = threadProblem(all);
      if (problem) {
        setStatus({ kind: "error", purpose: "merge", error: { kind: "validation", title: "The conversation is too long", message: problem, retryable: false } });
        return;
      }
    }
    const sentReply = all ? undefined : joinReplies(analysedReply, mask(said));
    if (sentReply && sentReply.length > MAX_REQUEST_CHARS) {
      setStatus({ kind: "error", purpose: "merge", error: { kind: "validation", title: "The replies are too long together", message: `All the replies are read together, up to ${MAX_REQUEST_CHARS.toLocaleString("en")} characters. Leave out what the review doesn’t need.`, retryable: false } });
      return;
    }
    // After a reply or a change of yours, the numbers may belong to an older list of questions.
    const changed = Boolean(analysedReply) || Boolean(added && later.length) || deleted.length > 0 || prev.some((i) => i.source === "user" || i.changedFrom);
    const answers = matchAnswers(mask(reply), questions, prev, projectType, changed);
    const sentText = all ? threadSource(all).text : analysedText;
    const out = await run("merge", { text: sentText, messages: all, reply: sentReply, projectType }, forceQuick || plan === "quick");
    if (!out) return;
    const answered = withAnswers(out.items, answers, out.res.projectType, { request: sentText, reply: sentReply, ranges: all && threadSource(all).ranges });
    const carried = carryOver({ previous: prev, next: answered, deleted, type: out.res.projectType, request: sentText, reply: sentReply });
    const newIds = new Set(added?.map((m) => m.id));
    // Quoted from this reply, and not the same as before it.
    const merged = carried.map((i) => {
      const quoted = i.origin === "reply" || (i.messageId !== undefined && newIds.has(i.messageId));
      return quoted && i.label !== "missing" && !prev.some((p) => p.id === i.id && p.label === i.label && p.quote === i.quote) ? { ...i, updated: true } : i;
    });
    const fromReply = merged.filter((i) => i.label === "confirmed" && (i.origin === "reply" || (i.messageId && newIds.has(i.messageId))));
    const resolved = prev
      .filter((p) => isOpen(p) && p.source !== "user")
      .filter(
        (p) =>
          (p.checklistField && fromReply.some((c) => c.checklistField === p.checklistField)) ||
          merged.some((n) => n.id === p.id && n.label === "confirmed"),
      )
      .map((p) => p.text);
    if (all && added) {
      setAnalysedText(sentText);
      setAnalysedMessages(all);
      setMessages((m) => [...m, ...added]);
    } else setAnalysedReply(sentReply);
    setReply("");
    setResult(out.res);
    setItems(merged);
    setProjectTypeState(out.res.projectType);
    setArrived("merge");
    setReplyDiff({ resolved, stillOpen: merged.filter(isOpen).length });
    setStatus({ kind: "done" });
    announce(merged);
  }, [reply, questions, analysedText, analysedMessages, analysedReply, later, readMore, mask, items, run, projectType, deleted, plan]);

  /* ---------- conversation input ---------- */
  const setThreadRaw = useCallback((raw: string, me?: string) => {
    setThreadRawState(raw);
    setMessages(raw.trim() ? parseThread(raw, me).messages : []);
  }, []);

  /* ---------- agreement and scope ---------- */
  const canAgree = readiness.confirmed > 0;
  const agree = useCallback(() => {
    if (!canAgree || sameAsLast(items, versions, agreedNot)) return null;
    const v = newVersion(items, versions, Date.now(), agreedNot);
    setVersions([...versions, v]);
    setJustAgreed(v.v);
    return v.v;
  }, [items, versions, canAgree, agreedNot]);

  /** Compare a message that came after the agreement with the agreed brief. Rules only, in this browser. */
  const checkLater = useCallback((): number | null => {
    const said = withoutOurQuestions(reply, questions.map((q) => q.text));
    if (!reply.trim() || versions.length === 0) return null;
    const before = [...(analysedMessages ?? [{ id: "m1", author: "client" as const, text: analysedText }]), ...later];
    const added = readMore(said, before);
    const found: ScopeAlert[] = [];
    added.forEach((m, n) => {
      if (m.author !== "client") return;
      const asked = (added[n - 1] ?? before.at(-1))?.author === "me" ? (added[n - 1] ?? before.at(-1))!.text : "";
      for (const a of detectChanges(items, m, new Date(), asked)) if (!isRepeat(a, [...alerts, ...found])) found.push(a);
    });
    setLater([...later, ...added.map(({ id, author, timestamp, text: t }) => ({ id, author, timestamp, text: t }))]);
    setAlerts([...alerts, ...found]);
    setNewMessages(added.map((m) => m.id));
    setReply("");
    setAnnouncement(found.length === 0 ? "No changes to the agreed brief in this message." : `${found.length} scope ${found.length === 1 ? "alert" : "alerts"}.`);
    return found.length;
  }, [reply, questions, versions.length, analysedMessages, analysedText, later, readMore, items, alerts]);

  const settleAlert = useCallback(
    (id: string, status: "accepted" | "dismissed" | "open") => {
      const a = alerts.find((x) => x.id === id);
      if (!a) return;
      if (status === "accepted") {
        const gone = a.type === "removed" ? items.find((i) => i.id === a.itemId) : undefined;
        if (gone && gone.source !== "user") setDeleted((d) => [...d, toDeleted(gone)].slice(-200));
        setItems(applyAlert(items, a, projectType));
      }
      setAlerts(alerts.map((x) => (x.id === id ? { ...x, status } : x)));
    },
    [alerts, items, projectType],
  );

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  /** `quick`: finish the same step with the rules in this browser instead. */
  const retry = useCallback((quick = false) => {
    // Repeat what did not work: from the banner, that is the review on screen.
    const purpose = status.kind === "error" ? status.purpose : "again";
    if (purpose === "merge") void mergeReply(quick);
    else if (purpose === "again") void reanalyse(quick);
    else void analyse(quick);
  }, [status, analyse, reanalyse, mergeReply]);

  const dismissError = useCallback(() => setStatus(result ? { kind: "done" } : { kind: "idle" }), [result]);

  /* ---------- editing ---------- */
  const updateItem = useCallback((id: string, patch: Partial<Pick<ReviewItem, "text" | "label" | "category" | "reason">>) => {
    setItems((its) =>
      its.map((i) => {
        if (i.id !== id) return i;
        // Remember what an analysed point said before the user's first change, so it can be shown and reset.
        const changedFrom = i.changedFrom ?? (i.source === "user" ? undefined : { label: i.label, text: i.text });
        const next = { ...i, ...patch, changedFrom };
        // Changed back to exactly the original: no longer "changed by you".
        if (changedFrom && next.label === changedFrom.label && next.text === changedFrom.text) delete next.changedFrom;
        return next;
      }),
    );
  }, []);

  const resetItem = useCallback((id: string) => {
    setItems((its) =>
      its.map((i) => {
        if (i.id !== id || !i.changedFrom) return i;
        const { changedFrom, ...rest } = i;
        return { ...rest, label: changedFrom.label, text: changedFrom.text };
      }),
    );
  }, []);

  const confirmCheck = useCallback((id: string) => setItems((its) => its.map((i) => (i.id === id ? { ...i, checkDone: true } : i))), []);

  /** The texts behind the review, for points added to it later. */
  const ownSources = useMemo(
    () => ({ request: analysedText, reply: analysedReply, ranges: analysedMessages && threadSource(analysedMessages).ranges }),
    [analysedText, analysedReply, analysedMessages],
  );

  const deleteItem = useCallback((id: string) => {
    const at = items.findIndex((i) => i.id === id);
    const gone = items[at];
    if (!gone) return () => {};
    const left = removePoint(items, id, { original: result?.items ?? [], deleted, type: projectType });
    // An answer to the user's own checklist: the open point comes back, also when it was added after the analysis.
    const rest = gone.own && gone.source === "user" ? mergeOwn(left, projectType, ownStore.read(), ownSources, dismissedFields(deleted)) : left;
    if (gone.source !== "user") setDeleted((d) => (d.some((x) => x.id === id) ? d : [...d, toDeleted(gone)].slice(-200)));
    setItems(rest);
    setActiveId((a) => (a === id ? null : a));
    // What the analysis had said about the topic, back in place of the user's own answer.
    const returned = new Set(rest.filter((r) => !items.some((i) => i.id === r.id)).map((r) => r.id));
    /** Puts the point back where it was. Whatever else changed since then stays. */
    return () => {
      setDeleted((d) => d.filter((x) => x.id !== id));
      setItems((its) => {
        if (its.some((i) => i.id === id)) return its;
        const now = its.filter((i) => !returned.has(i.id));
        return [...now.slice(0, at), gone, ...now.slice(at)];
      });
    };
  }, [items, result, deleted, projectType, ownSources]);

  const addItem = useCallback((category: Category, label: Label, itemText: string) => {
    const t = itemText.trim();
    if (!t) return null;
    const id = `u-${Date.now().toString(36)}-${++userCounter}`;
    setItems((its) => [...its, { id, category, label, text: t.slice(0, 400), source: "user" }]);
    return id;
  }, []);

  /** Fill in a "To be confirmed" row of the brief. */
  const fillIn = useCallback(
    (category: Category, field: string | undefined, answer: string) => {
      if (!answer.trim()) return null;
      const id = `u-${Date.now().toString(36)}-${++userCounter}`;
      setItems((its) => fillField(its, { id, category, field, text: answer }, projectType));
      return id;
    },
    [projectType],
  );

  /** Settle one Unclear point of the brief. A feature is its own decision; any other topic has one answer. */
  const fillOpen = useCallback(
    (id: string, answer: string) => {
      const item = items.find((i) => i.id === id);
      if (!item || !answer.trim()) return null;
      const field = item.checklistField;
      if (field && !["features", "core_features"].includes(field)) return fillIn(item.category, field, answer);
      updateItem(id, { label: "confirmed", text: answer.trim().slice(0, 400) });
      return id;
    },
    [items, fillIn, updateItem],
  );

  /** "in" makes it a deliverable, in the user's name. "open" takes a decision back. */
  const decideExclusion = useCallback(
    (id: string, what: "in" | "out" | "dismissed" | "open") => {
      const e = exclusions.find((x) => x.id === id);
      setDecisions((d) => [...d.filter((x) => x.id !== id), ...(what === "out" || what === "dismissed" ? [{ id, status: what }] : [])]);
      if (what === "in" && e) setItems((its) => [...its, includedPoint(e)]);
    },
    [exclusions],
  );

  const setProjectType = useCallback(
    (t: ProjectType) => {
      setProjectTypeState(t);
      setItems((its) => {
        const merged = mergeChecklist(its, t, dismissedFields(deleted));
        return seed ? merged : mergeOwn(merged, t, ownStore.read(), ownSources, dismissedFields(deleted));
      });
    },
    [deleted, seed, ownSources],
  );

  /** The user's checklist changed: the review on screen follows. */
  const applyOwn = useCallback(() => {
    if (!result || seed) return;
    setItems((its) => mergeOwn(its, projectType, ownStore.read(), ownSources, dismissedFields(deleted)));
  }, [result, seed, projectType, ownSources, deleted]);

  const editRequest = useCallback(() => {
    setStatus({ kind: "idle" });
  }, []);

  /** Put another review, or an earlier draft, in the place of this one. */
  const open = useCallback(
    (state: SessionState) => {
      abortRef.current?.abort();
      setStatus({ kind: "idle" });
      setReplyDiff(null);
      setArrived(null);
      setPreview(null);
      setNewMessages(NONE);
      setJustAgreed(null);
      setActiveId(null);
      setDoubted(null);
      hydrate(state);
    },
    [hydrate],
  );

  const clearAll = useCallback(() => {
    abortRef.current?.abort();
    setText("");
    setReply("");
    setAnalysedText("");
    setAnalysedReply(undefined);
    setResult(null);
    setItems([]);
    setDeleted([]);
    setReplyDiff(null);
    setThreadRawState("");
    setMessages([]);
    setAnalysedMessages(undefined);
    setDecisions([]);
    setReviewId(undefined);
    setClientName("");
    forgetAgreement();
    setProjectTypeState("other");
    setStatus({ kind: "idle" });
    setAnnouncement("Everything cleared.");
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  return {
    // input
    text, setText, redact, setRedact, reply, setReply, liveVague, inputMode, setInputMode, threadRaw, setThreadRaw, messages, setMessages,
    // analysis
    doubtful: doubted !== null && doubted === (inputMode === "conversation" ? threadRaw : text),
    status, result, analysedText, analysedReply, analysedMessages, analyse, reanalyse, mergeReply, cancel, retry, dismissError, editRequest, clearAll,
    // review
    items, projectType, setProjectType, updateItem, deleteItem, addItem, fillIn, fillOpen, applyOwn, agreedNot, decideExclusion, activeId, setActiveId,
    // after the agreement
    versions, agree, canAgree, agreedNow, later, alerts, checkLater, settleAlert,
    // the whole state, and back to an earlier one
    saved, load: hydrate, open, reviewId, setReviewId, clientName, setClientName,
    // outputs
    preview, newMessages, arrived, justAgreed, questions, brief, checklist, readiness, risk, replyDiff, announcement, resetItem, confirmCheck,
  };
}

export type BriefReadyState = ReturnType<typeof useBriefReady>;
