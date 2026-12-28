"use client";

import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { scrollBehavior } from "@/lib/motion";
import { DEMO_MESSAGE, SAMPLE_THREAD } from "@/lib/samples";
import type { SessionState } from "@/lib/types";
import { useBriefReady, type BriefReadyState } from "@/lib/use-briefready";
import { aiReady, type HealthState } from "@/lib/use-health";
import type { PlanState } from "@/lib/use-plan";
import { AnalysisProgress } from "./AnalysisProgress";
import { Spotlight } from "./Spotlight";
import { Button } from "./ui/button";
import { Workspace, type Start } from "./Workspace";

const LAST = 4;
const SEED: SessionState = { v: 1, text: "", result: null, items: [], inputMode: "conversation", threadRaw: SAMPLE_THREAD };

/** What each step has on screen. Steps 1 and 2 are the same review. */
const SHOW: Record<number, Start> = {
  1: { area: "review", tab: "brief" },
  2: { area: "review", tab: "brief" },
  3: { area: "source", tab: "brief" },
  4: { area: "outputs", tab: "alerts" },
};

/** What each step lights up. Step 2 is about one point. */
const LIT: Record<number, string> = { 1: "[data-source] [data-pulse-box]", 2: "#area-review", 3: "#reply-box", 4: "#area-outputs" };

interface Props {
  health: HealthState;
  plan: PlanState;
  proof?: string;
  onToast: (m: string, undo?: () => void) => void;
  onExit: () => void;
}

/**
 * "See what's new in Round 3": the sample conversation through the same review, agreement and scope
 * check as any other request. It has its own state, never saved, so the visitor's work is not touched.
 */
export function DemoTour({ health, plan, proof, onToast, onExit }: Props) {
  // Decided once: counting this review must not change what the caption says about it.
  const [ai, setAi] = useState<{ asked: boolean; usedUp: boolean } | null>(null);
  const s = useBriefReady({ plan: "full", limitReached: false, onAiReview: plan.countDemo, seed: SEED });
  const [step, setStep] = useState(1);
  /** The state each step started from, for Back. */
  const before = useRef<Record<number, SessionState>>({});
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    bar.current?.focus();
    return s.cancel;
  }, [s.cancel]);

  // Step 1, once it is known whether this server has an AI.
  const { analyse } = s;
  const ready = health !== undefined && s.messages.length > 0;
  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    const asked = aiReady(health) && !plan.reached;
    setAi({ asked, usedUp: plan.reached });
    void analyse(!asked);
  }, [ready, health, plan.reached, analyse]);

  // The AI did not answer: the rules do.
  const failed = s.status.kind === "error";
  useEffect(() => {
    if (failed) void analyse(true);
  }, [failed, analyse]);

  const done = s.status.kind === "done" && s.result !== null;
  const timeline = s.items.find((i) => i.history?.length && i.checklistField === "deadline") ?? s.items.find((i) => i.history?.length);
  const spotlight = step === 2 ? timeline?.id : step === 3 ? "reply" : undefined;

  // Bring what the caption talks about into view.
  const target = !done || step === 1 ? undefined : step === 2 ? timeline && `item-${timeline.id}` : step === 3 ? "reply" : undefined;
  useEffect(() => {
    if (!done) return;
    const frame = requestAnimationFrame(() => {
      const behavior = scrollBehavior();
      if (target) document.getElementById(target)?.scrollIntoView({ block: "center", behavior });
      else window.scrollTo({ top: 0, behavior });
    });
    return () => cancelAnimationFrame(frame);
  }, [done, step, target]);

  const next = () => {
    if (!done) return;
    if (step === LAST) return onExit();
    before.current[step] = s.saved;
    if (step === 2) {
      s.agree();
      s.setReply(DEMO_MESSAGE);
    }
    if (step === 3) s.checkLater();
    setStep(step + 1);
  };
  const back = () => {
    if (step === 1) return;
    s.load(before.current[step - 1]);
    setStep(step - 1);
  };

  const caption = done ? CAPTIONS[step](s, ai) : "Reading a sample WhatsApp conversation…";
  return (
    <div style={{ "--top": "4.75rem", "--bar": "5.5rem" } as CSSProperties} className="pb-52 sm:pb-40">
      {done ? (
        <Workspace key={SHOW[step].area} s={s} aiReady={aiReady(health)} onToast={onToast} proof={proof} demo={{ start: SHOW[step], spotlight, onCheck: next }} />
      ) : (
        <AnalysisProgress step={s.status.kind === "loading" ? s.status.step : 0} onCancel={onExit} purpose="analyse" preview={s.preview} className="pt-5" />
      )}

      {/* Keyed to nothing: the same light moves from step to step. */}
      {done && <Spotlight target={step === 2 && timeline ? `#${CSS.escape(`item-${timeline.id}`)}` : LIT[step]} />}

      <section ref={bar} tabIndex={-1} aria-label="Demo: what’s new in Round 3" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface shadow-float focus:outline-none">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 md:px-6">
          <div role="status" aria-live="polite" className="min-w-0 flex-1 basis-80">
            <p className="text-13 text-muted">
              Step {step} of {LAST}
            </p>
            <p key={done ? step : 0} className="demo-in demo-slide text-16 font-medium">
              {caption}
            </p>
          </div>
          <div className="flex items-center gap-2 max-sm:w-full">
            <Button variant="ghost" size="sm" onClick={onExit} className="-ml-2.5 max-sm:mr-auto">
              <X size={14} aria-hidden /> Exit demo
            </Button>
            {/* aria-disabled, not disabled: the keyboard stays on the button while a step runs. */}
            <Button size="sm" onClick={back} aria-disabled={step === 1}>
              <ArrowLeft size={14} aria-hidden /> Back
            </Button>
            <Button size="sm" variant="primary" onClick={next} aria-disabled={!done}>
              {step === LAST ? (
                <>
                  Finish <Check size={14} aria-hidden />
                </>
              ) : (
                <>
                  Next <ArrowRight size={14} aria-hidden />
                </>
              )}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

const CAPTIONS: Record<number, (s: BriefReadyState, ai: { asked: boolean; usedUp: boolean } | null) => string> = {
  1: (s, ai) => {
    if (s.result?.meta.mode === "full") return "This conversation was just read by the AI review.";
    const why = ai?.usedUp ? "today’s AI reviews are used up" : ai?.asked ? "the AI review did not answer" : "the AI review is not available right now";
    return `This conversation was just read by the Quick check (fixed rules, no AI), because ${why}.`;
  },
  2: () => "Every point quotes the client. The deadline shows how it changed.",
  3: () => "The brief is now agreed as version 1, and the client writes again. Press Next to check the message.",
  4: () => "Scope changes after agreement: added, changed, removed. The note to send back is under them.",
};
