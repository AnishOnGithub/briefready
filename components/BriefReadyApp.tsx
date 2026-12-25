"use client";

import { Eraser, PencilLine } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { briefToText } from "@/lib/brief";
import { copyText } from "@/lib/clipboard";
import { useBriefReady } from "@/lib/use-briefready";
import { useHealth } from "@/lib/use-health";
import { AnalysisProgress } from "./AnalysisProgress";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { ErrorPanel, ModeBanner } from "./Notices";
import { BriefView, OutputPanel, type OutputTab } from "./OutputPanel";
import { ReadinessMeter } from "./ReadinessMeter";
import { ReplyMerge } from "./ReplyMerge";
import { RequestInput } from "./RequestInput";
import { ReviewPane } from "./ReviewPane";
import { SampleChips } from "./SampleChips";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { SourcePane } from "./SourcePane";
import { Toast, useToast } from "./Toast";

type MobileTab = "request" | "review" | "brief";

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

export function BriefReadyApp() {
  const s = useBriefReady();
  const health = useHealth();
  const { toast, show } = useToast();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [outTab, setOutTab] = useState<OutputTab>("brief");
  const [mobileTab, setMobileTab] = useState<MobileTab>("review");

  const loading = s.status.kind === "loading";
  // Review shows when there is a result and we are not loading or back in edit mode.
  const showReview = s.result !== null && (s.status.kind === "done" || s.status.kind === "error");
  const inputMode = s.status.kind === "idle" || (s.status.kind === "error" && s.result === null);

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
      <Header onShowShortcuts={() => setShortcutsOpen(true)} />
      <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-6 md:px-8 md:py-8">
        <p className="sr-only" aria-live="polite" role="status">
          {s.announcement}
        </p>

        {s.status.kind === "error" && (
          <div className="mx-auto mb-5 max-w-3xl">
            <ErrorPanel error={s.status.error} onRetry={s.retry} onDismiss={s.dismissError} />
          </div>
        )}

        {loading && s.status.kind === "loading" && <AnalysisProgress step={s.status.step} onCancel={s.cancel} purpose={s.status.purpose} />}

        {inputMode && (
          <div className="rise mx-auto max-w-3xl">
            <h2 className="mb-5 font-serif text-3xl leading-tight md:text-[2.4rem]">
              Paste the client&rsquo;s request. <span className="italic text-ink-2">We&rsquo;ll mark it up.</span>
            </h2>
            <RequestInput value={s.text} onChange={s.setText} onAnalyse={() => void s.analyse()} busy={loading} redact={s.redact} onRedactChange={s.setRedact} health={health} />
            {s.liveVague.length > 0 && (
              <p className="mt-3 text-sm text-ink-2">
                <span className="vague">Vague wording</span> spotted already:{" "}
                {s.liveVague
                  .slice(0, 6)
                  .map((v) => `“${v.term}”`)
                  .join(", ")}
                {s.liveVague.length > 6 ? ` and ${s.liveVague.length - 6} more` : ""}.
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-rule pt-4">
              <SampleChips onPick={(smp) => s.setText(smp.text)} disabled={loading} />
              {s.result && (
                <button type="button" onClick={() => s.dismissError()} className="ml-auto text-sm text-ink-2 underline underline-offset-4 hover:text-ink">
                  Back to the last review
                </button>
              )}
            </div>
          </div>
        )}

        {showReview && s.result && (
          <div className="space-y-6">
            <div className="no-print flex flex-wrap items-center gap-3">
              <button type="button" onClick={s.editRequest} className="inline-flex items-center gap-1.5 rounded-sm border border-rule-strong px-3 py-1.5 text-sm hover:border-ink">
                <PencilLine size={14} aria-hidden /> Edit request
              </button>
              <button
                type="button"
                onClick={() => {
                  s.clearAll();
                  show("Everything cleared from this tab");
                }}
                className="inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-sm text-ink-2 hover:text-missing"
              >
                <Eraser size={14} aria-hidden /> Clear everything
              </button>
              <div className="w-full md:ml-auto md:w-auto md:min-w-[22rem]">
                <ModeBanner meta={s.result.meta} onRetry={s.retry} />
              </div>
            </div>

            {/* Mobile: Request / Review / Brief tabs */}
            <div role="tablist" aria-label="Sections" className="no-print sticky top-0 z-20 -mx-5 flex border-b border-rule bg-paper px-5 lg:hidden">
              {(["request", "review", "brief"] as MobileTab[]).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={mobileTab === t}
                  onClick={() => setMobileTab(t)}
                  className={`flex-1 border-b-2 py-2.5 text-sm capitalize ${mobileTab === t ? "border-ink font-medium" : "border-transparent text-ink-2"}`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <div className={`${mobileTab === "request" ? "block" : "hidden"} lg:block`}>
                <div className="flex flex-col gap-5 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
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
                <ReadinessMeter readiness={s.readiness} meta={s.result.meta} hasReply={Boolean(s.analysedReply)} projectType={s.projectType} onProjectTypeChange={s.setProjectType} />
                <div className="mt-5">
                  <ReviewPane
                    items={s.items}
                    projectType={s.projectType}
                    activeId={s.activeId}
                    setActiveId={s.setActiveId}
                    updateItem={s.updateItem}
                    deleteItem={s.deleteItem}
                    resetItem={s.resetItem}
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
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </>
  );
}

function Legend() {
  return (
    <p className="no-print flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-3">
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
