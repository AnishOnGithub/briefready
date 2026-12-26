"use client";

import { CircleCheck, Copy, Mail } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import {
  allToText,
  briefToText,
  checklistToText,
  questionsToMessage,
  questionsToText,
  TBC,
  type DraftBrief,
  type TextFormat,
  type Tone,
  buildChecklist,
  briefText,
} from "@/lib/brief";
import { PRIORITY_NAMES } from "@/lib/categories";
import { copyText, downloadText } from "@/lib/clipboard";
import type { ClientQuestion, ReviewItem } from "@/lib/types";
import type { BriefReadyState } from "@/lib/use-briefready";
import { AlertsView } from "./AlertsView";
import { VersionsView } from "./VersionsView";
import { Badge, EmptyState } from "./ui/bits";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/field";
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
  onToast: (msg: string) => void;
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
  const copy = async (what: string, text: string, kind = format === "markdown" ? " as Markdown" : " as plain text") => onToast((await copyText(text)) ? `${what} copied${kind}` : FAILED);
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
            <CopyButton onClick={() => copy("Brief", briefToText(brief, format))} label="Copy brief" title="Copy brief (Ctrl+Shift+C)" aria-keyshortcuts="Control+Shift+C Meta+Shift+C" />
          </Actions>
          <BriefView brief={brief} onSelectItem={onSelectItem} />
        </TabPanel>
        <TabPanel value="checklist" className="p-4">
          <Actions>
            {formats}
            <CopyButton onClick={() => copy("Checklist", checklistToText(checklist, format))} label="Copy checklist" />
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
            <CopyButton onClick={() => copy("Questions", questionsToText(questions, format))} label="Copy list" disabled={questions.length === 0} />
            <Button size="sm" variant="primary" onClick={() => copy("Message", questionsToMessage(questions, tone), "")} disabled={questions.length === 0}>
              <Mail size={14} aria-hidden /> Copy as message
            </Button>
          </Actions>
          <QuestionsView questions={questions} items={items} onSelectItem={onSelectItem} />
        </TabPanel>
        <TabPanel value="versions" className="p-4">
          <VersionsView versions={versions} items={items} agreedNow={s.agreedNow} onAgree={onAgree} />
        </TabPanel>
        <TabPanel value="alerts" className="p-4">
          <AlertsView alerts={alerts} agreedVersion={versions.at(-1)?.v} checked={s.later.length > 0} settle={s.settleAlert} onCopyNote={(t) => void copy("Note", t, "")} />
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

/** Everything at once, for the toolbar. */
export async function copyAll(s: BriefReadyState, format: TextFormat, onToast: (m: string) => void) {
  onToast((await copyText(allToText(s.brief, s.items, s.questions, format))) ? "Everything copied" : FAILED);
}
export function downloadAll(s: BriefReadyState, onToast: (m: string) => void) {
  downloadText("briefready-brief.md", allToText(s.brief, s.items, s.questions, "markdown"));
  onToast("Downloaded briefready-brief.md");
}

function CopyButton({ label, ...props }: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Button size="sm" {...props}>
      <Copy size={14} aria-hidden /> {label}
    </Button>
  );
}

export function BriefView({ brief, onSelectItem }: { brief: DraftBrief; onSelectItem?: (id: string) => void }) {
  return (
    <article>
      <Badge className="mb-3">Draft for review</Badge>
      <h2 className="text-16 font-semibold">{brief.title}</h2>
      <p className="mt-2 text-14 text-muted">{brief.summary}</p>
      <p className="mt-1 text-12 text-muted">Built only from confirmed points. Everything else is marked “{TBC}”.</p>
      <div className="mt-5 grid gap-y-5">
        {brief.sections.map((s) => (
          <section key={s.category} className="break-inside-avoid">
            <h3 className="mb-2 border-b border-line pb-1 text-14 font-semibold">{s.title}</h3>
            <dl className="space-y-1.5 text-13">
              {s.rows.map((r, i) => (
                <div key={i} className="grid grid-cols-[minmax(7rem,38%)_1fr] gap-3">
                  <dt className="text-muted">{r.label}</dt>
                  <dd>
                    {r.values.length === 0 ? (
                      <span className="tbc">{TBC}</span>
                    ) : (
                      <ul>
                        {r.values.map((v, k) =>
                          onSelectItem ? (
                            <li key={k}>
                              <button type="button" className="min-h-6 text-left hover:underline" onClick={() => onSelectItem(r.itemIds[k])}>
                                {v}
                              </button>
                            </li>
                          ) : (
                            <li key={k}>{v}</li>
                          ),
                        )}
                      </ul>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </article>
  );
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
                  <span className={`font-mono font-medium ${q.priority === 1 ? "text-missing" : q.priority === 2 ? "text-unclear" : "text-muted"}`}>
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
