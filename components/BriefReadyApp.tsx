"use client";

import { Eraser, PencilLine } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { briefToText } from "@/lib/brief";
import { copyText } from "@/lib/clipboard";
import { needsCheck } from "@/lib/confidence";
import { useBriefReady } from "@/lib/use-briefready";
import { useHealth } from "@/lib/use-health";
import { AnalysisProgress } from "./AnalysisProgress";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { HowItWorks } from "./HowItWorks";
import { ErrorPanel, ModeBanner } from "./Notices";
import { BriefView, OutputPanel, type OutputTab } from "./OutputPanel";
import { ReadinessMeter } from "./ReadinessMeter";
import { ReplyMerge } from "./ReplyMerge";
import { ReviewPane } from "./ReviewPane";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { SourcePane } from "./SourcePane";
import { StartScreen } from "./StartScreen";
import { Toast, useToast } from "./Toast";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

type MobileTab = "request" | "review" | "brief";

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

export function BriefReadyApp() {
  const s = useBriefReady();
  const health = useHealth();
  const { toast, show } = useToast();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [outTab, setOutTab] = useState<OutputTab>("brief");
  const [checkFirst, setCheckFirst] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>("review");

  const loading = s.status.kind === "loading";
  // Review shows when there is a result and we are not loading or back in edit mode.
  const showReview = s.result !== null && (s.status.kind === "done" || s.status.kind === "error");
  const inputMode = s.status.kind === "idle" || (s.status.kind === "error" && s.result === null);

  // On the start screen the steps are further down the page; elsewhere they open in a dialog.
  const showHowItWorks = () => {
    const title = document.getElementById("how-title");
    if (!title) return setHowOpen(true);
    title.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    title.focus({ preventScroll: true });
  };

  const copyBrief = useCallback(async () => {
    const ok = await copyText(briefToText(s.brief, "plain"));
    show(ok ? "Brief copied as plain text" : "Copy failed: please select and copy manually");
  }, [s.brief, show]);

  const selectItem = useCallback(
    (id: string) => {
      setMobileTab("review");
      s.setActiveId(id);
      requestAnimationFrame(() => {
        const el = document.getElementById(`item-${id}`);
        if (!el) return;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
        el.focus({ preventScroll: true });
      });
    },
    [s],
  );

  const showChecks = () => {
    setCheckFirst(true);
    const first = s.items.find(needsCheck);
    if (first) selectItem(first.id);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === "Enter") {
        e.preventDefault();
        if (inputMode) void s.analyse();
        else if (document.activeElement?.id === "reply") void s.mergeReply();
        return;
      }
      if (mod && e.shiftKey && (e.key === "C" || e.key === "c")) {
        if (!s.result) return;
        e.preventDefault();
        void copyBrief();
        return;
      }
      if (e.key === "?" && !isTyping(e.target) && !mod) {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inputMode, s, copyBrief]);

  return (
    <>
      <Header health={health} onShowShortcuts={() => setShortcutsOpen(true)} onShowHowItWorks={showHowItWorks} />
      <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-6 md:py-10">
        <p className="sr-only" aria-live="polite" role="status">
          {s.announcement}
        </p>

        {s.status.kind === "error" && (
          <div className="mx-auto mb-6 max-w-4xl">
            <ErrorPanel error={s.status.error} onRetry={s.retry} onDismiss={s.dismissError} />
          </div>
        )}

        {loading && s.status.kind === "loading" && <AnalysisProgress step={s.status.step} onCancel={s.cancel} purpose={s.status.purpose} />}

        {inputMode && (
          <StartScreen
            value={s.text}
            onChange={s.setText}
            onAnalyse={() => void s.analyse()}
            redact={s.redact}
            onRedactChange={s.setRedact}
            health={health}
            vague={s.liveVague}
            onBack={s.result ? s.dismissError : undefined}
          />
        )}

        {showReview && s.result && (
          <div className="space-y-6">
            <div className="no-print flex flex-wrap items-center gap-3">
              <h1 className="sr-only">Review of the client’s request</h1>
              <Button onClick={s.editRequest}>
                <PencilLine size={14} aria-hidden /> Edit request
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  s.clearAll();
                  show("Everything cleared from this tab");
                }}
              >
                <Eraser size={14} aria-hidden /> Clear everything
              </Button>
              <div className="w-full md:ml-auto md:w-auto md:min-w-[22rem]">
                <ModeBanner meta={s.result.meta} onRetry={s.retry} />
              </div>
            </div>

            {/* Mobile: Request / Review / Brief tabs */}
            <div role="tablist" aria-label="Sections" className="no-print sticky top-14 z-20 -mx-4 flex border-b border-line bg-canvas px-4 md:-mx-6 md:px-6 lg:hidden">
              {(["request", "review", "brief"] as MobileTab[]).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={mobileTab === t}
                  onClick={() => setMobileTab(t)}
                  className={`flex-1 border-b-2 py-2.5 text-13 capitalize ${mobileTab === t ? "border-accent font-medium" : "border-transparent font-medium text-muted"}`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <div className={`${mobileTab === "request" ? "block" : "hidden"} lg:block`}>
                <div className="flex flex-col gap-5 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100vh-5.5rem)]">
                  <SourcePane
                    title="Original request"
                    text={s.analysedText}
                    items={s.items}
                    origin="request"
                    vague={s.result.vagueTerms}
                    activeId={s.activeId}
                    setActiveId={s.setActiveId}
                    onSelectItem={selectItem}
                  />
                  {s.analysedReply && (
                    <SourcePane
                      title="Client reply"
                      text={s.analysedReply}
                      items={s.items}
                      origin="reply"
                      vague={[]}
                      activeId={s.activeId}
                      setActiveId={s.setActiveId}
                      onSelectItem={selectItem}
                    />
                  )}
                  <Legend />
                </div>
              </div>

              <div className={`${mobileTab === "review" ? "block" : "hidden"} lg:block`}>
                <ReadinessMeter readiness={s.readiness} meta={s.result.meta} hasReply={Boolean(s.analysedReply)} projectType={s.projectType} onProjectTypeChange={s.setProjectType} onShowChecks={showChecks} />
                <div className="mt-5">
                  <ReviewPane
                    items={s.items}
                    projectType={s.projectType}
                    activeId={s.activeId}
                    setActiveId={s.setActiveId}
                    updateItem={s.updateItem}
                    deleteItem={s.deleteItem}
                    resetItem={s.resetItem}
                    confirmCheck={s.confirmCheck}
                    checkFirst={checkFirst}
                    setCheckFirst={setCheckFirst}
                    addItem={s.addItem}
                    onToast={show}
                  />
                </div>
              </div>
            </div>

            <div className={`${mobileTab === "brief" ? "block" : "hidden"} space-y-6 lg:block`}>
              <OutputPanel
                brief={s.brief}
                checklist={s.checklist}
                questions={s.questions}
                items={s.items}
                tab={outTab}
                setTab={setOutTab}
                onToast={show}
                onSelectItem={selectItem}
              />
              <ReplyMerge reply={s.reply} setReply={s.setReply} onMerge={() => void s.mergeReply()} busy={loading} diff={s.replyDiff} merged={Boolean(s.analysedReply)} />
            </div>

            {/* Print: a clean one-page brief */}
            <div id="print-brief" className="hidden print:block">
              <BriefView brief={s.brief} printable />
            </div>
          </div>
        )}
      </main>
      <Footer health={health} />
      <Toast toast={toast} />
      <Dialog open={howOpen} onClose={() => setHowOpen(false)} title="How it works" wide>
        <HowItWorks />
      </Dialog>
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </>
  );
}

function Legend() {
  return (
    <p className="no-print flex flex-wrap items-center gap-x-4 gap-y-1 text-12 text-muted">
      <span>
        <span className="mark mark-confirmed">confirmed</span>
      </span>
      <span>
        <span className="mark mark-unclear">unclear</span>
      </span>
      <span>
        <span className="vague">vague word</span>
      </span>
      <span>Hover a point to find its words; click a highlight to find its point.</span>
    </p>
  );
}
