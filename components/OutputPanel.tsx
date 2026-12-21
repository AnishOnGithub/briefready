"use client";

import { Copy, Download, FileText, ListChecks, Mail, MessageSquareText, Printer } from "lucide-react";
import { useState } from "react";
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

const TABS: { id: OutputTab; label: string; short: string; Icon: typeof FileText }[] = [
  { id: "brief", label: "Draft brief", short: "Brief", Icon: FileText },
  { id: "checklist", label: "Deliverables checklist", short: "Checklist", Icon: ListChecks },
  { id: "questions", label: "Client questions", short: "Questions", Icon: MessageSquareText },
];

export function OutputPanel({ brief, checklist, questions, items, tab, setTab, onToast, onSelectItem }: Props) {
  const [format, setFormat] = useState<TextFormat>("plain");
  const [tone, setTone] = useState<Tone>("friendly");

  const copy = async (what: string, text: string) => {
    const ok = await copyText(text);
    onToast(ok ? `${what} copied${what === "Message" ? "" : format === "markdown" ? " as Markdown" : " as plain text"}` : "Copy failed: please select and copy manually");
  };

  return (
    <section aria-label="Outputs" className="rounded-sm border border-rule">
      <div role="tablist" aria-label="Output" className="flex overflow-x-auto border-b border-rule">
        {TABS.map(({ id, label, short, Icon }) => (
          <button
            key={id}
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={(e) => {
              const i = TABS.findIndex((t) => t.id === tab);
              if (e.key === "ArrowRight") setTab(TABS[(i + 1) % TABS.length].id);
              if (e.key === "ArrowLeft") setTab(TABS[(i + TABS.length - 1) % TABS.length].id);
            }}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 sm:px-4 text-sm transition-colors ${
              tab === id ? "border-ink font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink"
            }`}
          >
            <Icon size={15} aria-hidden />
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{short}</span>
            {id === "questions" && <span className="font-mono text-xs text-ink-3">{questions.length}</span>}
          </button>
        ))}
      </div>

      {/* Copy toolbar */}
      <div className="no-print flex flex-wrap items-center gap-2 border-b border-rule bg-paper-2 px-4 py-2.5">
        <fieldset className="mr-2 flex items-center gap-1 text-xs">
          <legend className="sr-only">Copy format</legend>
          {(["plain", "markdown"] as TextFormat[]).map((f) => (
            <label key={f} className={`cursor-pointer rounded-sm px-2 py-1 ${format === f ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"}`}>
              <input type="radio" name="format" value={f} checked={format === f} onChange={() => setFormat(f)} className="sr-only" />
              {f === "plain" ? "Plain text" : "Markdown"}
            </label>
          ))}
        </fieldset>
        <ToolButton onClick={() => copy("Brief", briefToText(brief, format))} label="Copy brief" shortcut="Ctrl+Shift+C" />
        <ToolButton onClick={() => copy("Checklist", checklistToText(checklist, format))} label="Copy checklist" />
        <ToolButton onClick={() => copy("Questions", questionsToText(questions, format))} label="Copy questions" />
        <ToolButton onClick={() => copy("Everything", allToText(brief, items, questions, format))} label="Copy all" />
        <span className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              downloadText("briefready-brief.md", allToText(brief, items, questions, "markdown"));
              onToast("Downloaded briefready-brief.md");
            }}
            className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1.5 text-sm text-ink-2 hover:bg-paper-3 hover:text-ink"
          >
            <Download size={14} aria-hidden /> .md
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1.5 text-sm text-ink-2 hover:bg-paper-3 hover:text-ink">
            <Printer size={14} aria-hidden /> Print / PDF
          </button>
        </span>
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="p-5 md:p-7">
        {tab === "brief" && <BriefView brief={brief} onSelectItem={onSelectItem} />}
        {tab === "checklist" && <ChecklistView checklist={checklist} />}
        {tab === "questions" && (
          <QuestionsView
            questions={questions}
            items={items}
            tone={tone}
            setTone={setTone}
            onCopyMessage={() => copy("Message", questionsToMessage(questions, tone))}
            onSelectItem={onSelectItem}
          />
        )}
      </div>
    </section>
  );
}

function ToolButton({ onClick, label, shortcut }: { onClick: () => void; label: string; shortcut?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-keyshortcuts={shortcut === "Ctrl+Shift+C" ? "Control+Shift+C Meta+Shift+C" : undefined}
      className="inline-flex items-center gap-1.5 rounded-sm border border-rule-strong bg-paper px-2.5 py-1.5 text-sm hover:border-ink"
    >
      <Copy size={13} aria-hidden /> {label}
    </button>
  );
}

export function BriefView({ brief, onSelectItem, printable }: { brief: DraftBrief; onSelectItem?: (id: string) => void; printable?: boolean }) {
  return (
    <article className="font-serif">
      <p className="mb-2 font-sans text-[0.7rem] font-medium uppercase tracking-[0.16em] text-ink-3">Draft for review</p>
      <h2 className="text-2xl leading-tight md:text-[1.7rem]">{brief.title}</h2>
      <p className="mt-2 text-[1.02rem] italic text-ink-2">{brief.summary}</p>
      <p className="mt-1 font-sans text-xs text-ink-3">Built only from confirmed points. Everything else is marked “{TBC}”.</p>
      <div className={`mt-6 grid gap-x-10 gap-y-6 ${printable ? "" : "md:grid-cols-2"}`}>
        {brief.sections.map((s) => (
          <section key={s.category} className="break-inside-avoid">
            <h3 className="mb-2 border-b border-rule pb-1 text-lg">{s.title}</h3>
            <dl className="space-y-1.5 font-sans text-[0.9rem]">
              {s.rows.map((r, i) => (
                <div key={i} className="grid grid-cols-[minmax(7rem,38%)_1fr] gap-3">
                  <dt className="text-ink-3">{r.label}</dt>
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

function ChecklistView({ checklist }: { checklist: ReturnType<typeof buildChecklist> }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  return (
    <div className="grid gap-8 md:grid-cols-2">
      {checklist.map((g) => (
        <fieldset key={g.category}>
          <legend className="mb-2 font-serif text-lg">{g.title}</legend>
          {g.entries.length === 0 ? (
            <p className="text-sm text-ink-3">
              <span className="tbc">{TBC}</span> No confirmed {g.title.toLowerCase()} yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {g.entries.map((e) => (
                <li key={e.id}>
                  <label className="flex cursor-pointer items-start gap-3 text-[0.95rem]">
                    <input
                      type="checkbox"
                      checked={Boolean(done[e.id])}
                      onChange={(ev) => setDone((d) => ({ ...d, [e.id]: ev.target.checked }))}
                      className="mt-1 h-4 w-4 accent-[var(--confirmed)]"
                    />
                    <span className={done[e.id] ? "text-ink-3 line-through" : ""}>{briefText(e)}</span>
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
        <fieldset className="flex items-center gap-1 text-sm">
          <legend className="sr-only">Message tone</legend>
          {(["friendly", "formal"] as Tone[]).map((t) => (
            <label key={t} className={`cursor-pointer rounded-sm border px-2.5 py-1 ${tone === t ? "border-ink bg-ink text-paper" : "border-rule-strong text-ink-2 hover:text-ink"}`}>
              <input type="radio" name="tone" value={t} checked={tone === t} onChange={() => setTone(t)} className="sr-only" />
              {t === "friendly" ? "Friendly" : "Formal"}
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          onClick={onCopyMessage}
          disabled={questions.length === 0}
          className="inline-flex items-center gap-2 rounded-sm bg-ink px-3.5 py-1.5 text-sm font-medium text-paper disabled:opacity-40"
        >
          <Mail size={14} aria-hidden /> Copy as message
        </button>
        <span className="text-xs text-ink-3">Greeting, numbered questions and sign-off, ready to paste.</span>
      </div>

      {questions.length === 0 ? (
        <p className="text-ink-2">No open questions: every point is confirmed.</p>
      ) : (
        <ol className="space-y-3">
          {questions.map((q, i) => (
            <li key={q.id} className="grid grid-cols-[1.75rem_1fr] gap-x-2">
              <span className="pt-0.5 text-right font-mono text-sm text-ink-3">{i + 1}.</span>
              <div>
                <p className="font-serif text-[1.05rem]">{q.text}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
                  <span className={`font-mono font-medium ${q.priority === 1 ? "text-missing" : q.priority === 2 ? "text-unclear" : "text-ink-3"}`}>
                    P{q.priority} · {PRIORITY_NAMES[q.priority]}
                  </span>
                  <span aria-hidden>·</span>
                  <span>resolves</span>
                  {q.resolves.map((id) => {
                    const it = byId.get(id);
                    return it ? (
                      <button key={id} type="button" onClick={() => onSelectItem(id)} className="underline decoration-rule-strong underline-offset-2 hover:text-ink">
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
