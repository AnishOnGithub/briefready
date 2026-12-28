"use client";

import { CircleCheck, Mail } from "lucide-react";
import type { ReactNode } from "react";
import {
  allToText,
  briefToText,
  checklistToText,
  questionsToMessage,
  questionsToText,
  TBC,
  type TextFormat,
  type Tone,
  buildChecklist,
  briefText,
} from "@/lib/brief";
import { PRIORITY_NAMES } from "@/lib/categories";
import { details, letterhead, withLetterhead } from "@/lib/details";
import { copyText, downloadText } from "@/lib/clipboard";
import type { ClientQuestion, ReviewItem } from "@/lib/types";
import type { BriefReadyState } from "@/lib/use-briefready";
import { AlertsView } from "./AlertsView";
import { BriefView } from "./BriefView";
import { PRIORITY_TONE } from "./QuestionsCard";
import { VersionsView } from "./VersionsView";
import { EmptyState } from "./ui/bits";
import { CopyButton } from "./ui/copy-button";
import { Checkbox, Input } from "./ui/field";
import { Segmented } from "./ui/segmented";
import { Tab, TabList, TabPanel, Tabs } from "./ui/tabs";

export type OutputTab = "brief" | "checklist" | "questions" | "versions" | "alerts";

interface Props {
  s: BriefReadyState;
  tab: OutputTab;
  setTab: (t: OutputTab) => void;
  view: OutputView;
  setView: (v: OutputView) => void;
  onAgree: () => void;
  onToast: (msg: string, undo?: () => void) => void;
  onSelectItem: (id: string) => void;
}

/** Choices that must outlive the panel, which moves between a column, a drawer and a tab. */
export interface OutputView {
  format: TextFormat;
  tone: Tone;
  done: Record<string, boolean>;
}
export const DEFAULT_VIEW: OutputView = { format: "plain", tone: "friendly", done: {} };

const FAILED = "Copy failed: please select and copy manually";

export function OutputPanel({ s, tab, setTab, view, setView, onAgree, onToast, onSelectItem }: Props) {
  const { brief, checklist, questions, items, versions, alerts } = s;
  const { format, tone, done } = view;
  const open = alerts.filter((a) => a.status === "open").length;
  const copy = (what: string, text: string, kind = format === "markdown" ? " as Markdown" : " as plain text") => put(text, `${what} copied${kind}`, onToast);
  const formats = (
    <Segmented
      label="Copy format"
      value={format}
      onChange={(f) => setView({ ...view, format: f })}
      options={[
        { value: "plain", label: "Plain text" },
        { value: "markdown", label: "Markdown" },
      ]}
    />
  );

  return (
    <section aria-label="Outputs">
      <Tabs value={tab} onValueChange={(t) => setTab(t as OutputTab)}>
        <TabList aria-label="Output">
          <Tab value="brief">Brief</Tab>
          <Tab value="checklist">Checklist</Tab>
          <Tab value="questions">
            Questions <Count n={questions.length} />
          </Tab>
          <Tab value="versions">
            Versions <Count n={versions.length} />
          </Tab>
          <Tab value="alerts">
            Alerts <Count n={open} strong />
          </Tab>
        </TabList>

        <TabPanel value="brief" className="p-4">
          <Actions>
            {formats}
            <CopyButton onCopy={() => copy("Brief", briefToText(brief, format))} label="Copy brief" title="Copy brief (Ctrl+Shift+C)" aria-keyshortcuts="Control+Shift+C Meta+Shift+C" />
          </Actions>
          <label className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-13 text-muted">
            Client name (optional)
            <Input className="h-8 min-w-40 flex-1 text-13" maxLength={80} autoComplete="off" value={s.clientName} onChange={(e) => s.setClientName(e.target.value)} placeholder="For the printed brief" />
          </label>
          <BriefView
            brief={brief}
            agreed={s.agreedNow ? versions.at(-1) : undefined}
            press={s.justAgreed}
            onSelectItem={onSelectItem}
            onFill={(category, field, text) => {
              const id = s.fillIn(category, field, text);
              if (id) onToast("Added to the brief as Confirmed");
              return id;
            }}
            onFillOpen={(itemId, text) => {
              const id = s.fillOpen(itemId, text);
              if (id) onToast("Added to the brief as Confirmed");
              return id;
            }}
            onDecide={(e, what) => {
              s.decideExclusion(e.id, what);
              if (what === "in") onToast("Added to Deliverables");
              if (what === "out") onToast("Marked as not included");
              if (what === "dismissed") onToast("Taken off the list", () => s.decideExclusion(e.id, "open"));
            }}
          />
        </TabPanel>
        <TabPanel value="checklist" className="p-4">
          <Actions>
            {formats}
            <CopyButton onCopy={() => copy("Checklist", checklistToText(checklist, format))} label="Copy checklist" />
          </Actions>
          <ChecklistView checklist={checklist} done={done} setDone={(d) => setView({ ...view, done: d })} />
        </TabPanel>
        <TabPanel value="questions" className="p-4">
          <Actions>
            <Segmented
              label="Message tone"
              value={tone}
              onChange={(t) => setView({ ...view, tone: t })}
              options={[
                { value: "friendly", label: "Friendly" },
                { value: "formal", label: "Formal" },
              ]}
            />
            <CopyButton onCopy={() => copy("Questions", questionsToText(questions, format))} label="Copy list" disabled={questions.length === 0} />
            <CopyButton variant="primary" icon={<Mail size={14} aria-hidden />} label="Copy as message" onCopy={() => copyMessage(s, tone, onToast)} disabled={questions.length === 0} />
          </Actions>
          <QuestionsView questions={questions} items={items} onSelectItem={onSelectItem} />
        </TabPanel>
        <TabPanel value="versions" className="p-4">
          <VersionsView versions={versions} items={items} out={s.agreedNot} agreedNow={s.agreedNow} canAgree={s.canAgree} onAgree={onAgree} />
        </TabPanel>
        <TabPanel value="alerts" className="p-4">
          <AlertsView alerts={alerts} agreed={versions.at(-1)} fresh={s.newMessages} checked={s.later.length > 0} settle={s.settleAlert} onCopyNote={(t) => copy("Note", t, "")} />
        </TabPanel>
      </Tabs>
    </section>
  );
}

function Count({ n, strong }: { n: number; strong?: boolean }) {
  if (n === 0) return null;
  return strong ? <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-12 text-accent-fg">{n}</span> : <span className="font-mono text-12 text-muted">{n}</span>;
}

const Actions = ({ children }: { children: ReactNode }) => <div className="no-print mb-4 flex flex-wrap items-center gap-2 border-b border-line pb-4">{children}</div>;

/** Copies, says how it went, and passes that on to the button. */
async function put(text: string, done: string, onToast: (m: string) => void): Promise<boolean> {
  const ok = await copyText(text);
  onToast(ok ? done : FAILED);
  return ok;
}

/** The questions as one message, for the client. */
export const copyMessage = (s: BriefReadyState, tone: Tone, onToast: (m: string) => void) => put(questionsToMessage(s.questions, tone), "Message copied", onToast);

/** Everything at once, for the toolbar. */
export const copyAll = (s: BriefReadyState, format: TextFormat, onToast: (m: string) => void) => put(allToText(s.brief, s.items, s.questions, format), "Everything copied", onToast);
export function downloadAll(s: BriefReadyState, onToast: (m: string) => void) {
  const text = allToText(s.brief, s.items, s.questions, "markdown");
  downloadText("briefready-brief.md", withLetterhead(text, letterhead(details.read(), s.clientName, new Date())));
  onToast("Downloaded briefready-brief.md");
}

function ChecklistView({
  checklist,
  done,
  setDone,
}: {
  checklist: ReturnType<typeof buildChecklist>;
  done: Record<string, boolean>;
  setDone: (d: Record<string, boolean>) => void;
}) {
  return (
    <div className="grid gap-6">
      {checklist.map((g) => (
        <fieldset key={g.category}>
          <legend className="mb-2 text-14 font-semibold">{g.title}</legend>
          {g.entries.length === 0 ? (
            <p className="text-13 text-muted">
              <span className="tbc">{TBC}</span> No confirmed {g.title.toLowerCase()} yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {g.entries.map((e) => (
                <li key={e.id}>
                  <label className="flex cursor-pointer items-start gap-3 text-14">
                    <Checkbox
                      checked={Boolean(done[e.id])}
                      onChange={(ev) => setDone({ ...done, [e.id]: ev.target.checked })}
                      className="mt-[3px]"
                    />
                    <span className={done[e.id] ? "text-muted line-through" : ""}>{briefText(e)}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
      ))}
    </div>
  );
}

function QuestionsView({
  questions,
  items,
  onSelectItem,
}: {
  questions: ClientQuestion[];
  items: ReviewItem[];
  onSelectItem: (id: string) => void;
}) {
  const byId = new Map(items.map((i) => [i.id, i]));
  return (
    <div>
      {questions.length === 0 ? (
        <EmptyState icon={<CircleCheck size={16} aria-hidden />} title="No open questions">
          Every point is confirmed.
        </EmptyState>
      ) : (
        <ol className="space-y-3">
          {questions.map((q, i) => (
            <li key={q.id} className="grid grid-cols-[1.75rem_1fr] gap-x-2">
              <span className="pt-0.5 text-right font-mono text-13 text-muted">{i + 1}.</span>
              <div>
                <p className="text-14">{q.text}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-12 text-muted">
                  <span className={`font-mono font-medium ${PRIORITY_TONE[q.priority]}`}>
                    P{q.priority} · {PRIORITY_NAMES[q.priority]}
                  </span>
                  <span aria-hidden>·</span>
                  <span>{q.resolves.some((id) => byId.get(id)?.label !== "confirmed") ? "resolves" : "about"}</span>
                  {q.resolves.map((id) => {
                    const it = byId.get(id);
                    return it ? (
                      <button key={id} type="button" onClick={() => onSelectItem(id)} className="min-h-6 text-left underline decoration-field underline-offset-2 hover:text-fg">
                        {it.text.length > 40 ? `${it.text.slice(0, 40)}…` : it.text}
                      </button>
                    ) : null;
                  })}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
