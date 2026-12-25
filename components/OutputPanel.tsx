"use client";

import { ChevronDown, CircleCheck, Copy, Download, Mail, Printer } from "lucide-react";
import { useState, type ComponentProps } from "react";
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
import { Badge, EmptyState } from "./ui/bits";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/field";
import { Menu, MenuItem } from "./ui/menu";
import { Segmented } from "./ui/segmented";
import { Tab, TabList, TabPanel, Tabs } from "./ui/tabs";

export type OutputTab = "brief" | "checklist" | "questions";

interface Props {
  brief: DraftBrief;
  checklist: ReturnType<typeof buildChecklist>;
  questions: ClientQuestion[];
  items: ReviewItem[];
  tab: OutputTab;
  setTab: (t: OutputTab) => void;
  onToast: (msg: string) => void;
  onSelectItem: (id: string) => void;
}

const TABS: { id: OutputTab; label: string; short: string }[] = [
  { id: "brief", label: "Draft brief", short: "Brief" },
  { id: "checklist", label: "Deliverables checklist", short: "Checklist" },
  { id: "questions", label: "Client questions", short: "Questions" },
];

export function OutputPanel({ brief, checklist, questions, items, tab, setTab, onToast, onSelectItem }: Props) {
  const [format, setFormat] = useState<TextFormat>("plain");
  const [tone, setTone] = useState<Tone>("friendly");
  const [done, setDone] = useState<Record<string, boolean>>({});

  const copy = async (what: string, text: string) => {
    const ok = await copyText(text);
    onToast(ok ? `${what} copied${what === "Message" ? "" : format === "markdown" ? " as Markdown" : " as plain text"}` : "Copy failed: please select and copy manually");
  };

  return (
    <section aria-label="Outputs" className="rounded-card border border-line bg-surface">
      <Tabs value={tab} onValueChange={(t) => setTab(t as OutputTab)}>
        <TabList aria-label="Output">
          {TABS.map(({ id, label, short }) => (
            <Tab key={id} value={id}>
              <span className="hidden sm:inline">{label}</span>
              <span className="sm:hidden">{short}</span>
              {id === "questions" && <span className="font-mono text-12 text-muted">{questions.length}</span>}
            </Tab>
          ))}
        </TabList>

        <div className="no-print flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <Segmented
            label="Copy format"
            value={format}
            onChange={setFormat}
            options={[
              { value: "plain", label: "Plain text" },
              { value: "markdown", label: "Markdown" },
            ]}
          />
          <CopyButton onClick={() => copy("Brief", briefToText(brief, format))} label="Copy brief" title="Copy brief (Ctrl+Shift+C)" aria-keyshortcuts="Control+Shift+C Meta+Shift+C" />
          <CopyButton onClick={() => copy("Checklist", checklistToText(checklist, format))} label="Copy checklist" />
          <CopyButton onClick={() => copy("Questions", questionsToText(questions, format))} label="Copy questions" />
          <CopyButton onClick={() => copy("Everything", allToText(brief, items, questions, format))} label="Copy all" />
          <span className="ml-auto">
            <Menu
              trigger={
                <Button size="sm">
                  Export <ChevronDown size={14} aria-hidden />
                </Button>
              }
            >
              <MenuItem
                onSelect={() => {
                  downloadText("briefready-brief.md", allToText(brief, items, questions, "markdown"));
                  onToast("Downloaded briefready-brief.md");
                }}
              >
                <Download size={14} aria-hidden /> Download .md
              </MenuItem>
              {/* After the menu has closed, or the browser prints it too. */}
              <MenuItem onSelect={() => setTimeout(() => window.print(), 200)}>
                <Printer size={14} aria-hidden /> Print or save as PDF
              </MenuItem>
            </Menu>
          </span>
        </div>

        <TabPanel value="brief" className="p-5 md:p-6">
          <BriefView brief={brief} onSelectItem={onSelectItem} />
        </TabPanel>
        <TabPanel value="checklist" className="p-5 md:p-6">
          <ChecklistView checklist={checklist} done={done} setDone={setDone} />
        </TabPanel>
        <TabPanel value="questions" className="p-5 md:p-6">
          <QuestionsView
            questions={questions}
            items={items}
            tone={tone}
            setTone={setTone}
            onCopyMessage={() => copy("Message", questionsToMessage(questions, tone))}
            onSelectItem={onSelectItem}
          />
        </TabPanel>
      </Tabs>
    </section>
  );
}

function CopyButton({ label, ...props }: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Button size="sm" {...props}>
      <Copy size={14} aria-hidden /> {label}
    </Button>
  );
}

export function BriefView({ brief, onSelectItem, printable }: { brief: DraftBrief; onSelectItem?: (id: string) => void; printable?: boolean }) {
  return (
    <article>
      <Badge className="mb-3">Draft for review</Badge>
      <h2 className="text-20 font-semibold ">{brief.title}</h2>
      <p className="mt-2 text-14 text-muted">{brief.summary}</p>
      <p className="mt-1 text-12 text-muted">Built only from confirmed points. Everything else is marked “{TBC}”.</p>
      <div className={`mt-6 grid gap-x-10 gap-y-6 ${printable ? "" : "md:grid-cols-2"}`}>
        {brief.sections.map((s) => (
          <section key={s.category} className="break-inside-avoid">
            <h3 className="mb-2 border-b border-line pb-1 text-16 font-semibold">{s.title}</h3>
            <dl className="space-y-1.5 text-14">
              {s.rows.map((r, i) => (
                <div key={i} className="grid grid-cols-[minmax(7rem,38%)_1fr] gap-3">
                  <dt className="text-muted">{r.label}</dt>
                  <dd>
                    {r.values.length === 0 ? (
                      <span className="tbc">{TBC}</span>
                    ) : (
                      <ul className="space-y-0.5">
                        {r.values.map((v, k) =>
                          onSelectItem ? (
                            <li key={k}>
                              <button type="button" className="text-left hover:underline" onClick={() => onSelectItem(r.itemIds[k])}>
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
    <div className="grid gap-8 md:grid-cols-2">
      {checklist.map((g) => (
        <fieldset key={g.category}>
          <legend className="mb-2 text-16 font-semibold">{g.title}</legend>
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
  tone,
  setTone,
  onCopyMessage,
  onSelectItem,
}: {
  questions: ClientQuestion[];
  items: ReviewItem[];
  tone: Tone;
  setTone: (t: Tone) => void;
  onCopyMessage: () => void;
  onSelectItem: (id: string) => void;
}) {
  const byId = new Map(items.map((i) => [i.id, i]));
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          label="Message tone"
          value={tone}
          onChange={setTone}
          options={[
            { value: "friendly", label: "Friendly" },
            { value: "formal", label: "Formal" },
          ]}
        />
        <Button variant="primary" onClick={onCopyMessage} disabled={questions.length === 0}>
          <Mail size={14} aria-hidden /> Copy as message
        </Button>
        <span className="text-12 text-muted">Greeting, numbered questions and sign-off, ready to paste.</span>
      </div>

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
                  <span>resolves</span>
                  {q.resolves.map((id) => {
                    const it = byId.get(id);
                    return it ? (
                      <button key={id} type="button" onClick={() => onSelectItem(id)} className="underline decoration-field underline-offset-2 hover:text-fg">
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
