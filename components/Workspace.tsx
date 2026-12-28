"use client";

import { ChevronDown, CircleCheck, Copy, Download, Ellipsis, Eraser, FileCheck2, Link2, PanelRight, PencilLine, Printer, RefreshCw } from "lucide-react";
import { useState } from "react";
import { needsCheck } from "@/lib/confidence";
import { isProjectRequest } from "@/lib/is-request";
import { pulse, useFirst, reducedMotion, scrollBehavior } from "@/lib/motion";
import { threadSource } from "@/lib/thread";
import type { BriefReadyState } from "@/lib/use-briefready";
import { useMedia } from "@/lib/use-media";
import { ModeBanner, NotARequest } from "./Notices";
import { AgreeButton, CANNOT_AGREE } from "./AgreeButton";
import { copyAll, copyMessage, DEFAULT_VIEW, downloadAll, OutputPanel, type OutputTab } from "./OutputPanel";
import { PrintBrief } from "./PrintBrief";
import { QuestionsCard } from "./QuestionsCard";
import { ReadinessMeter } from "./ReadinessMeter";
import { ReplyBox } from "./ReplyBox";
import { ReviewPane } from "./ReviewPane";
import { ShareDialog } from "./ShareDialog";
import { SourcePane } from "./SourcePane";
import { ThreadPane } from "./ThreadPane";
import { Button } from "./ui/button";
import { CopyButton } from "./ui/copy-button";
import { Dialog } from "./ui/dialog";
import { Morph } from "./ui/flip";
import { Menu, MenuItem } from "./ui/menu";
import { Tab, TabList, Tabs } from "./ui/tabs";

export type Area = "source" | "review" | "outputs";
const AREAS: { id: Area; name: string }[] = [
  { id: "source", name: "Request" },
  { id: "review", name: "Review" },
  { id: "outputs", name: "Outputs" },
];

/** Below the header (56px) and the toolbar (53px), and above the demo's bar when there is one. */
const COLUMN = "xl:sticky xl:top-[var(--top,7.5rem)] xl:max-h-[calc(100dvh-1rem-var(--top,7.5rem)-var(--bar,0px))]";
const SOURCE = "md:sticky md:top-[var(--top,7.5rem)] md:max-h-[calc(100dvh-1rem-var(--top,7.5rem)-var(--bar,0px))]";

/** What is on screen first. */
export interface Start {
  area: Area;
  tab: OutputTab;
}
interface Props {
  s: BriefReadyState;
  aiReady: boolean;
  onToast: (m: string, undo?: () => void) => void;
  proof?: string;
  /** Kept on this device, so clearing the tab does not delete it. */
  kept?: boolean;
  /** In the guided demo: its own bar replaces the toolbar, and one thing is outlined (a point's id, or "reply"). */
  demo?: { start: Start; spotlight?: string; onCheck: () => void };
}

/**
 * The review: what the client wrote, what it means, and what to do with it. Three columns on a
 * desktop, two and a drawer on a tablet, one tab at a time on a phone.
 */
export function Workspace({ s, aiReady, onToast, proof, kept, demo }: Props) {
  const wide = useMedia("(min-width: 1280px)");
  const phone = useMedia("(max-width: 767px)");
  const [area, setArea] = useState<Area>(demo?.start.area ?? "review");
  const [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState<OutputTab>(demo?.start.tab ?? "brief");
  const [view, setView] = useState(DEFAULT_VIEW);
  const [sharing, setSharing] = useState(false);
  const [checkFirst, setCheckFirst] = useState(false);
  /** The review arrives in place of its grey shapes. */
  const arriving = useFirst(s.result, "workspace") && s.arrived !== null ? "arrive" : "";
  /** The rules' highlights change over to the AI's, until the first edit. */
  const before = arriving && s.result?.meta.mode === "full" && s.items === s.result.items ? s.preview?.items : undefined;
  // On a tablet the outputs are a drawer, which would cover the demo's bar: there they take the review's place.
  const inline = demo?.start.area === "outputs" && !wide && !phone;
  if (!s.result) return null;

  const shareItem = (
    <MenuItem onSelect={() => setSharing(true)}>
      <Link2 size={14} aria-hidden /> Share read-only brief
    </MenuItem>
  );

  /** The AI found nothing the client said, or the user had junk analysed anyway. */
  const nothingSaid = s.result.items.every((i) => i.label === "missing") && (s.result.meta.mode === "full" || !isProjectRequest(s.analysedText));

  const focus = (id: string) =>
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: scrollBehavior() });
      el.focus({ preventScroll: true });
      // Once the page has stopped moving.
      setTimeout(() => pulse(el), reducedMotion() ? 0 : 250);
    });
  const selectItem = (id: string) => {
    setArea("review");
    setDrawer(false);
    s.setActiveId(id);
    // After the drawer has closed and given its focus back.
    if (drawer) setTimeout(() => focus(`item-${id}`), 200);
    else focus(`item-${id}`);
  };
  // On a phone the areas share one scroll position; each one opens at its top.
  const openArea = (a: Area) => {
    setArea(a);
    if (phone) requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  };
  const showOutput = (t: OutputTab) => {
    setTab(t);
    openArea("outputs");
    if (!wide && !phone) setDrawer(true);
  };
  /** From the questions card. On a wide screen the outputs are already there, so the keyboard goes to the tab. */
  const goToOutput = (t: OutputTab) => {
    showOutput(t);
    if (wide) requestAnimationFrame(() => document.querySelector<HTMLElement>("#area-outputs [role=tab][data-state=active]")?.focus());
  };
  const selectAlert = (id: string) => {
    showOutput("alerts");
    setTimeout(() => focus(`alert-${id}`), wide || phone ? 0 : 200);
  };
  const showChecks = () => {
    setCheckFirst(true);
    const first = s.items.find(needsCheck);
    if (first) selectItem(first.id);
  };

  const agreed = s.versions.at(-1)?.v;
  const agree = () => {
    // Nothing on a touch screen shows a tooltip, so the reason is said here too.
    if (!s.canAgree) return onToast(CANNOT_AGREE);
    const v = s.agree();
    if (v) onToast(`Version ${v} agreed and saved in this tab`);
  };
  const checkLater = () => {
    const n = s.checkLater();
    if (n === null) return;
    showOutput("alerts");
    onToast(n === 0 ? "No changes to the agreed brief" : n === 1 ? "1 scope alert" : `${n} scope alerts`);
  };
  const clear = () => {
    s.clearAll();
    onToast(kept ? "Cleared from this tab. It stays in Recent reviews" : "Everything cleared from this tab");
  };
  const all = () => copyAll(s, view.format, onToast);
  const download = () => downloadAll(s, onToast);
  // After the menu has closed, or the browser prints it too.
  const print = () => setTimeout(() => window.print(), 200);

  const outputs = <OutputPanel s={s} tab={tab} setTab={setTab} view={view} setView={setView} onAgree={agree} onToast={onToast} onSelectItem={selectItem} />;
  const questionsCard = <QuestionsCard questions={s.questions} onCopy={() => copyMessage(s, view.tone, onToast)} onSeeAll={() => goToOutput("questions")} onOpenBrief={() => goToOutput("brief")} />;
  const pane = { activeId: s.activeId, setActiveId: s.setActiveId };

  return (
    <div>
      <h1 className="sr-only">Review of the client’s request</h1>
      {!demo && (
        <div role="toolbar" aria-label="Review actions" className="no-print sticky top-14 z-20 -mx-4 flex items-center gap-2 border-b border-line bg-canvas px-4 py-3 md:-mx-6 md:px-6">
          <Button size="sm" onClick={s.editRequest}>
            <PencilLine size={14} aria-hidden /> Edit request
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void s.reanalyse()} className="max-md:hidden">
            <RefreshCw size={14} aria-hidden /> Re-analyse
          </Button>
          <div className="ml-auto flex items-center gap-2">
            <Morph id={s.agreedNow ? "chip" : "button"}>
              {s.agreedNow ? (
                <span className="flex items-center gap-1.5 whitespace-nowrap px-1 text-13 font-medium text-confirmed">
                  <CircleCheck size={14} aria-hidden /> Agreed as version {agreed}
                </span>
              ) : (
                <AgreeButton variant="primary" ready={s.canAgree} onClick={agree}>
                  <FileCheck2 size={14} aria-hidden />
                  {agreed ? `Agree version ${agreed + 1}` : phone ? "Mark as agreed" : "Mark brief as agreed"}
                </AgreeButton>
              )}
            </Morph>
            <CopyButton label="Copy all" onCopy={all} className="max-md:hidden" />
            <span className="hidden md:block">
              <Menu
                trigger={
                  <Button size="sm">
                    Export <ChevronDown size={14} aria-hidden />
                  </Button>
                }
              >
                <MenuItem onSelect={download}>
                  <Download size={14} aria-hidden /> Download .md
                </MenuItem>
                <MenuItem onSelect={print}>
                  <Printer size={14} aria-hidden /> Print or save as PDF
                </MenuItem>
                {shareItem}
              </Menu>
            </span>
            <Button size="sm" variant="destructive" onClick={clear} className="max-md:hidden" aria-label="Clear everything">
              <Eraser size={14} aria-hidden /> Clear
            </Button>
            <Button size="sm" onClick={() => setDrawer(true)} className="max-md:hidden xl:hidden">
              <PanelRight size={14} aria-hidden /> Outputs
            </Button>
            <span className="md:hidden">
              <Menu
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label="More actions">
                    <Ellipsis size={16} aria-hidden />
                  </Button>
                }
              >
                <MenuItem onSelect={() => void s.reanalyse()}>
                  <RefreshCw size={14} aria-hidden /> Re-analyse
                </MenuItem>
                <MenuItem onSelect={() => void all()}>
                  <Copy size={14} aria-hidden /> Copy all
                </MenuItem>
                <MenuItem onSelect={download}>
                  <Download size={14} aria-hidden /> Download .md
                </MenuItem>
                <MenuItem onSelect={print}>
                  <Printer size={14} aria-hidden /> Print or save as PDF
                </MenuItem>
                {shareItem}
                <MenuItem onSelect={clear}>
                  <Eraser size={14} aria-hidden /> Clear everything
                </MenuItem>
              </Menu>
            </span>
          </div>
        </div>
      )}

      {phone && (
        <Tabs value={area} onValueChange={(a) => openArea(a as Area)} className={`no-print sticky z-10 -mx-4 bg-canvas ${demo ? "top-14" : "top-[6.8125rem]"}`}>
          <TabList aria-label="Sections" className="px-0">
            {AREAS.map(({ id, name }) => (
              // The areas stay in the page, so what is typed in one is kept while another shows.
              <Tab key={id} value={id} aria-controls={`area-${id}`} className="flex-1 justify-center">
                {name}
              </Tab>
            ))}
          </TabList>
        </Tabs>
      )}

      <div className="mt-5 grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,8fr)_minmax(0,6fr)]">
        <div id="area-source" className={`${phone && area !== "source" ? "hidden" : "flex"} flex-col gap-4 ${SOURCE} md:overflow-y-auto`}>
          {s.analysedMessages ? (
            <ThreadPane title="Conversation" messages={s.analysedMessages} ranges={threadSource(s.analysedMessages).ranges} items={s.items} vague={s.result.vagueTerms} {...pane} before={before} onSelect={selectItem} />
          ) : (
            <SourcePane title="Original request" text={s.analysedText} items={s.items} origin="request" vague={s.result.vagueTerms} {...pane} before={before} onSelectItem={selectItem} />
          )}
          {s.analysedReply && <SourcePane title="Client reply" text={s.analysedReply} items={s.items} origin="reply" vague={[]} {...pane} onSelectItem={selectItem} />}
          {s.later.length > 0 && <ThreadPane title="After the agreement" messages={s.later} alerts={s.alerts} fresh={s.newMessages} {...pane} onSelect={selectAlert} />}
          {!phone && questionsCard}
          <ReplyBox
            reply={s.reply}
            setReply={s.setReply}
            onMerge={() => void s.mergeReply()}
            onCheck={demo?.onCheck ?? checkLater}
            agreedVersion={agreed}
            diff={s.replyDiff}
            again={Boolean(s.analysedReply) || Boolean(s.replyDiff)}
            spotlight={demo?.spotlight === "reply"}
          />
        </div>

        <div id="area-review" className={`${(phone && area !== "review") || inline ? "hidden" : ""} ${arriving} min-w-0 space-y-5`}>
          <ModeBanner meta={s.result.meta} aiReady={aiReady} onRetry={() => s.retry()} />
          {nothingSaid && <NotARequest />}
          <ReadinessMeter
            readiness={s.readiness}
            risk={s.risk}
            meta={s.result.meta}
            hasReply={Boolean(s.analysedReply)}
            thread={Boolean(s.analysedMessages)}
            projectType={s.projectType}
            onProjectTypeChange={s.setProjectType}
            onShowChecks={showChecks}
            proof={proof}
          />
          {phone && questionsCard}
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
            analysis={s.result}
            resume={s.arrived === "merge" || s.arrived === "again"}
            onToast={onToast}
            spotlight={demo?.spotlight}
          />
        </div>

        {(wide || phone || inline) && (
          <div id="area-outputs" className={`${phone && area !== "outputs" ? "hidden" : ""} ${arriving} min-w-0 rounded-card border border-line bg-surface ${COLUMN} xl:overflow-y-auto`}>
            {outputs}
          </div>
        )}
      </div>

      {!wide && !phone && !inline && (
        <Dialog open={drawer} onClose={() => setDrawer(false)} title="Outputs" drawer>
          {outputs}
        </Dialog>
      )}

      <ShareDialog s={s} open={sharing} onClose={() => setSharing(false)} onToast={onToast} />
      <PrintBrief brief={s.brief} clientName={s.clientName} />
    </div>
  );
}
