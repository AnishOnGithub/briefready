"use client";

import { useCallback, useEffect, useState } from "react";
import { briefToText } from "@/lib/brief";
import { copyText } from "@/lib/clipboard";
import type { Example } from "@/lib/example";
import { scrollBehavior } from "@/lib/motion";
import { useBriefReady } from "@/lib/use-briefready";
import { aiReady, useHealth } from "@/lib/use-health";
import { usePlan } from "@/lib/use-plan";
import { useReviews } from "@/lib/use-reviews";
import { AnalysisProgress } from "./AnalysisProgress";
import { DemoTour } from "./DemoTour";
import { DetailsDialog } from "./DetailsDialog";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { HowItWorks } from "./HowItWorks";
import { ErrorPanel } from "./Notices";
import { OwnChecklistDialog } from "./OwnChecklistDialog";
import { whyNoAi } from "./PlanChooser";
import { PlansDialog } from "./PlansDialog";
import { ReviewsDialog } from "./ReviewsDialog";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { StartScreen } from "./StartScreen";
import { Toast, useToast } from "./Toast";
import { Dialog } from "./ui/dialog";
import { Workspace } from "./Workspace";

type Open = "shortcuts" | "how" | "plans" | "reviews" | "details" | "own" | null;

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

/** `proof`: how the app was tested, read from the last evaluation when the page was built. `example`: the request beside the headline, marked up by the rules at the same moment. */
export function BriefReadyApp({ proof, example }: { proof?: string; example: Example }) {
  const health = useHealth();
  const plan = usePlan();
  // The AI review is the default wherever it works.
  const review = whyNoAi(health) ? "quick" : (plan.choice ?? "full");
  const s = useBriefReady({ plan: review, limitReached: plan.reached, onAiReview: plan.countReview });
  const { toast, show, close } = useToast();
  const [open, setOpen] = useState<Open>(null);
  const [demo, setDemo] = useState<"off" | "on" | "left">("off");
  const inDemo = demo === "on";

  // Review shows when there is a result and we are not loading or back in edit mode.
  const showReview = !inDemo && s.result !== null && (s.status.kind === "done" || s.status.kind === "error");
  const editing = !inDemo && (s.status.kind === "idle" || (s.status.kind === "error" && s.result === null));
  const reviews = useReviews(s, showReview, show);
  const agreed = s.versions.length > 0;

  /** From the menu: the panel opens, because what it means to switch this is said there. */
  const keep = (on: boolean) => {
    reviews.keep(on);
    setOpen("reviews");
  };

  // On the start screen the steps are further down the page; elsewhere they open in a dialog.
  const showHowItWorks = () => {
    const title = document.getElementById("how-title");
    if (!title) return setOpen("how");
    title.scrollIntoView({ behavior: scrollBehavior() });
    title.focus({ preventScroll: true });
  };

  const copyBrief = useCallback(async () => {
    const ok = await copyText(briefToText(s.brief, "plain"));
    show(ok ? "Brief copied as plain text" : "Copy failed: please select and copy manually");
  }, [s.brief, show]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === "Enter") {
        e.preventDefault();
        if (inDemo) return;
        if (editing) void s.analyse();
        else if (document.activeElement?.id === "reply" && !agreed) void s.mergeReply();
        return;
      }
      if (mod && e.shiftKey && (e.key === "C" || e.key === "c")) {
        if (!s.result || inDemo) return;
        e.preventDefault();
        void copyBrief();
        return;
      }
      if (e.key === "?" && !isTyping(e.target) && !mod) {
        e.preventDefault();
        setOpen("shortcuts");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing, inDemo, agreed, s, copyBrief]);

  return (
    <>
      <Header health={health} onShowShortcuts={() => setOpen("shortcuts")} onShowHowItWorks={showHowItWorks} onShowPlans={() => setOpen("plans")} onShowReviews={() => setOpen("reviews")} onShowDetails={() => setOpen("details")} onShowOwn={() => setOpen("own")} keep={reviews.shelf.keep} onKeep={keep} />
      <main id="main" className={`mx-auto w-full max-w-[1440px] flex-1 px-4 md:px-6 ${showReview || inDemo || s.status.kind === "loading" ? "pb-10" : "py-6 md:py-10"}`}>
        <p className="sr-only" aria-live="polite" role="status">
          {s.announcement}
        </p>

        {inDemo && <DemoTour health={health} plan={plan} proof={proof} onToast={show} onExit={() => setDemo("left")} />}

        {!inDemo && s.status.kind === "error" && (
          <div className={`mx-auto mb-6 max-w-4xl ${showReview ? "pt-6" : ""}`}>
            <ErrorPanel error={s.status.error} onRetry={() => s.retry()} onQuick={() => s.retry(true)} onDismiss={s.dismissError} />
          </div>
        )}

        {!inDemo && s.status.kind === "loading" && <AnalysisProgress step={s.status.step} onCancel={s.cancel} purpose={s.status.purpose} preview={s.preview} className="pt-6 md:pt-[4.5625rem]" />}

        {editing && (
          <StartScreen
            chooser={{ value: review, onChange: plan.choose, plan, onShowPlans: () => setOpen("plans") }}
            mode={s.inputMode}
            setMode={s.setInputMode}
            value={s.text}
            onChange={s.setText}
            threadRaw={s.threadRaw}
            setThreadRaw={s.setThreadRaw}
            messages={s.messages}
            setMessages={s.setMessages}
            onAnalyse={() => void s.analyse()}
            redact={s.redact}
            onRedactChange={s.setRedact}
            health={health}
            quick={review === "quick"}
            vague={s.liveVague}
            doubtful={s.doubtful}
            onAnyway={() => void s.analyse(false, true)}
            example={example}
            onDemo={() => setDemo("on")}
            focusDemo={demo === "left"}
            onBack={s.result ? s.dismissError : undefined}
          />
        )}

        {showReview && <Workspace s={s} aiReady={aiReady(health)} onToast={show} proof={proof} kept={reviews.shelf.list.some((r) => r.id === s.reviewId)} />}
      </main>
      <Footer health={health} />
      <Toast toast={toast} onClose={close} raised={inDemo} />
      <Dialog open={open === "how"} onClose={() => setOpen(null)} title="How it works" wide>
        <HowItWorks />
      </Dialog>
      <ReviewsDialog
        open={open === "reviews"}
        onClose={() => setOpen(null)}
        shelf={reviews.shelf}
        blocked={reviews.blocked}
        asking={reviews.asking}
        onAnswered={reviews.answered}
        onKeep={reviews.keep}
        current={showReview ? s.reviewId : undefined}
        busy={s.status.kind === "loading"}
        onOpen={(id) => {
          if (!reviews.open(id)) return;
          setDemo("off");
          setOpen(null);
        }}
        onDelete={reviews.remove}
        onDeleteAll={reviews.removeAll}
      />
      <OwnChecklistDialog
        open={open === "own"}
        onClose={() => {
          setOpen(null);
          s.applyOwn();
        }}
      />
      <DetailsDialog open={open === "details"} onClose={() => setOpen(null)} />
      <PlansDialog open={open === "plans"} onClose={() => setOpen(null)} plan={plan} />
      <ShortcutsDialog open={open === "shortcuts"} onClose={() => setOpen(null)} />
    </>
  );
}
