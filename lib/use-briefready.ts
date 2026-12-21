"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { postAnalyze, type UiError } from "./api-client";
import { buildBrief, buildChecklist } from "./brief";
import { mergeChecklist } from "./merge";
import { buildResult, runRules } from "./pipeline";
import { buildQuestions, isOpen } from "./questions";
import { verifyQuotes } from "./quote-check";
import { computeReadiness } from "./readiness";
import { redact as redactText } from "./redact";
import { SessionStateSchema } from "./schemas";
import { detectVagueTerms } from "./vague-terms";
import type { AnalysisResult, Category, Label, ProjectType, ReviewItem, SessionState } from "./types";

export const STEPS = ["Checking vague wording", "Extracting requirements", "Verifying quotes", "Building brief"] as const;

export type Status =
  | { kind: "idle" }
  | { kind: "loading"; step: number; purpose: "analyse" | "merge" }
  | { kind: "error"; error: UiError; purpose: "analyse" | "merge" }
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
const tick = () => new Promise((r) => setTimeout(r, 0));
let userCounter = 0;

export function useBriefReady() {
  const [text, setText] = useState("");
  const [redact, setRedact] = useState(false);
  const [reply, setReply] = useState("");
  const [analysedText, setAnalysedText] = useState("");
  const [analysedReply, setAnalysedReply] = useState<string | undefined>(undefined);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [projectType, setProjectTypeState] = useState<ProjectType>("other");
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [replyDiff, setReplyDiff] = useState<ReplyDiff | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [restored, setRestored] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  /* ---------- session safety: this tab only ---------- */
  const hydrate = useCallback((saved: SessionState | null) => {
    if (saved) {
      setText(saved.text);
      setRedact(Boolean(saved.redact));
      setReply(saved.reply ?? "");
      setAnalysedText(saved.analysedText ?? "");
      setAnalysedReply(saved.analysedReply);
      setResult(saved.result);
      setItems(saved.items);
      setDismissed(saved.dismissed ?? []);
      if (saved.projectType) setProjectTypeState(saved.projectType);
      if (saved.result) setStatus({ kind: "done" });
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    // sessionStorage only exists in the browser, so it is read once after hydration
    // (reading it during render would mismatch the prerendered HTML).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    hydrate(readSession());
  }, [hydrate]);

  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ v: 1, text, redact, reply, analysedText, analysedReply, result, items, projectType, dismissed }),
      );
    } catch {
      /* quota or private mode: state just won't survive a reload */
    }
  }, [restored, text, redact, reply, analysedText, analysedReply, result, items, projectType, dismissed]);

  /* ---------- derived, live from the edited items ---------- */
  const questions = useMemo(() => buildQuestions(items, projectType, result?.questions ?? []), [items, projectType, result]);
  const brief = useMemo(() => buildBrief(items, projectType), [items, projectType]);
  const checklist = useMemo(() => buildChecklist(items), [items]);
  const readiness = useMemo(() => computeReadiness(items, projectType), [items, projectType]);
  const liveVague = useMemo(() => detectVagueTerms(text), [text]);

  const announce = (its: ReviewItem[]) => {
    const c = its.filter((i) => i.label === "confirmed").length;
    const u = its.filter((i) => i.label === "unclear").length;
    const m = its.filter((i) => i.label === "missing").length;
    setAnnouncement(`Analysis complete: ${c} confirmed, ${u} unclear, ${m} missing.`);
  };

  /** Runs the 4 real steps. Returns the new items, or null on failure. */
  const run = useCallback(
    async (purpose: "analyse" | "merge", body: { text: string; reply?: string; projectType?: ProjectType }) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setAnnouncement("");

      // Step 1: vague wording, checked locally (no network).
      setStatus({ kind: "loading", step: 0, purpose });
      runRules(body.text);
      await tick();

      // Step 2: the server extracts requirements (model, or rules/demo fallback).
      setStatus({ kind: "loading", step: 1, purpose });
      const outcome = await postAnalyze({ text: body.text, reply: body.reply, projectType: body.projectType, redact }, { signal: ctrl.signal });
      if (ctrl.signal.aborted && !outcome.ok && outcome.error.kind === "cancelled") {
        setStatus(result ? { kind: "done" } : { kind: "idle" });
        return null;
      }

      let res: AnalysisResult;
      if (outcome.ok) {
        res = outcome.result;
      } else if (outcome.error.kind === "invalid_response") {
        // The reply failed validation: fall back to the rule-based review, built here in the browser.
        const started = Date.now();
        res = buildResult({
          sources: { request: body.text, reply: body.reply },
          rules: runRules(body.text),
          mode: "rules_only",
          override: body.projectType,
          startedAt: started,
          notice: "The server's reply could not be read, so this is the rule-based review.",
        });
      } else {
        setStatus({ kind: "error", error: outcome.error, purpose });
        return null;
      }

      // Step 3: verify every quote again, here, against the exact text on screen.
      setStatus({ kind: "loading", step: 2, purpose });
      await tick();
      const checked = verifyQuotes(res.items, { request: body.text, reply: body.reply });

      // Step 4: build the brief, checklist and questions (derived from items).
      setStatus({ kind: "loading", step: 3, purpose });
      await tick();
      return { res: { ...res, items: checked.items }, items: checked.items };
    },
    [redact, result],
  );

  const analyse = useCallback(async () => {
    const raw = text;
    if (!raw.trim() || status.kind === "loading") return;
    const sent = redact ? redactText(raw).text : raw;
    const out = await run("analyse", { text: sent });
    if (!out) return;
    setAnalysedText(sent);
    setAnalysedReply(undefined);
    setReply("");
    setReplyDiff(null);
    setDismissed([]);
    setResult(out.res);
    setItems(out.items);
    setProjectTypeState(out.res.projectType);
    setStatus({ kind: "done" });
    announce(out.items);
  }, [text, redact, run, status.kind]);

  const mergeReply = useCallback(async () => {
    if (!reply.trim() || !analysedText || status.kind === "loading") return;
    const sentReply = redact ? redactText(reply).text : reply;
    const prev = items;
    const out = await run("merge", { text: analysedText, reply: sentReply, projectType });
    if (!out) return;
    // Keep the user's own items; drop the user's deletions from the new checklist too.
    const userItems = prev.filter((i) => i.source === "user");
    // Carry over the user's edits to AI/rule points when the same point comes back
    // (same id and quote).
    const original = new Map((result?.items ?? []).map((i) => [i.id, i]));
    const edits = new Map(
      prev
        .filter((p) => p.source !== "user" && original.has(p.id))
        .filter((p) => p.text !== original.get(p.id)!.text || p.label !== original.get(p.id)!.label)
        .map((p) => [p.id, p]),
    );
    const carried = out.items.map((n) => {
      const e = edits.get(n.id);
      // If the reply changed this point's label, the new analysis wins.
      if (!e || e.quote !== n.quote || n.label !== original.get(n.id)!.label) return n;
      return { ...n, text: e.text, label: e.label, changedFrom: e.changedFrom };
    });
    const merged = mergeChecklist([...carried, ...userItems], out.res.projectType, new Set(dismissed));
    const fromReply = merged.filter((i) => i.origin === "reply" && i.label === "confirmed");
    const resolved = prev
      .filter((p) => isOpen(p) && p.source !== "user")
      .filter(
        (p) =>
          (p.checklistField && fromReply.some((c) => c.checklistField === p.checklistField)) ||
          merged.some((n) => n.id === p.id && n.label === "confirmed"),
      )
      .map((p) => p.text);
    setAnalysedReply(sentReply);
    setResult(out.res);
    setItems(merged);
    setProjectTypeState(out.res.projectType);
    setReplyDiff({ resolved, stillOpen: merged.filter(isOpen).length });
    setStatus({ kind: "done" });
    announce(merged);
  }, [reply, analysedText, redact, items, result, run, projectType, dismissed, status.kind]);

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  const retry = useCallback(() => {
    if (status.kind === "error" && status.purpose === "merge") void mergeReply();
    else void analyse();
  }, [status, analyse, mergeReply]);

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

  const deleteItem = useCallback((id: string) => {
    setItems((its) => {
      const it = its.find((i) => i.id === id);
      if (it?.source === "checklist" && it.checklistField) setDismissed((d) => Array.from(new Set([...d, it.checklistField!])));
      return its.filter((i) => i.id !== id);
    });
    setActiveId((a) => (a === id ? null : a));
  }, []);

  const addItem = useCallback((category: Category, label: Label, itemText: string) => {
    const t = itemText.trim();
    if (!t) return null;
    const id = `u-${Date.now().toString(36)}-${++userCounter}`;
    setItems((its) => [...its, { id, category, label, text: t.slice(0, 400), source: "user" }]);
    return id;
  }, []);

  const setProjectType = useCallback(
    (t: ProjectType) => {
      setProjectTypeState(t);
      setItems((its) => mergeChecklist(its, t, new Set(dismissed)));
    },
    [dismissed],
  );

  const editRequest = useCallback(() => {
    setStatus({ kind: "idle" });
  }, []);

  const clearAll = useCallback(() => {
    abortRef.current?.abort();
    setText("");
    setReply("");
    setAnalysedText("");
    setAnalysedReply(undefined);
    setResult(null);
    setItems([]);
    setDismissed([]);
    setReplyDiff(null);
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
    text, setText, redact, setRedact, reply, setReply, liveVague,
    // analysis
    status, result, analysedText, analysedReply, analyse, mergeReply, cancel, retry, dismissError, editRequest, clearAll,
    // review
    items, projectType, setProjectType, updateItem, deleteItem, addItem, activeId, setActiveId,
    // outputs
    questions, brief, checklist, readiness, replyDiff, announcement, resetItem,
  };
}

export type BriefReadyState = ReturnType<typeof useBriefReady>;
