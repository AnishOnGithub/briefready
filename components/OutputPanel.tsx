"use client";

import { Check, CircleCheck, Mail, Pencil, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import {
  allToText,
  BRIEF_NOTE,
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
import { openText, type OpenPoint } from "@/lib/open-point";
import { PRIORITY_NAMES } from "@/lib/categories";
import { details, letterhead, withLetterhead } from "@/lib/details";
import { copyText, downloadText } from "@/lib/clipboard";
import { useFirst } from "@/lib/motion";
import type { BriefVersion, Category, ClientQuestion, ReviewItem } from "@/lib/types";
import type { BriefReadyState } from "@/lib/use-briefready";
import { AlertsView } from "./AlertsView";
import { PRIORITY_TONE } from "./QuestionsCard";
import { ExclusionsSection, type Decide } from "./ExclusionsSection";
import { VersionsView } from "./VersionsView";
import { Badge, EmptyState } from "./ui/bits";
import { IconButton } from "./ui/button";
import { CopyButton } from "./ui/copy-button";
import { Checkbox, Input } from "./ui/field";
import { Morph } from "./ui/flip";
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

type Fill = (category: Category, field: string | undefined, text: string) => string | null;

/** With `onFill`, every "To be confirmed" and every Unclear value can be filled in where it stands. Print shows plain text. */
export function BriefView({ brief, agreed, press, onSelectItem, onFill, onFillOpen, onDecide }: { brief: DraftBrief; /** The version that is exactly this. */ agreed?: BriefVersion; /** The version agreed just now: its stamp is pressed on, once. */ press?: number | null; onSelectItem?: (id: string) => void; onFill?: Fill; onFillOpen?: (itemId: string, text: string) => string | null; onDecide?: Decide }) {
  /** The point filled in last: its value fades in with a tick. */
  const [filled, setFilled] = useState<string | null>(null);
  const keep = (id: string | null) => {
    if (id) setFilled(id);
    return id;
  };
  return (
    <article>
      <Badge className="mb-3">Draft for review</Badge>
      {agreed && <Stamp key={agreed.at} version={agreed} press={press === agreed.v} />}
      <h2 className="text-16 font-semibold">{brief.title}</h2>
      <p className="mt-2 text-14 text-muted">{brief.summary}</p>
      <p className="mt-1 text-12 text-muted">{BRIEF_NOTE}</p>
      <div className="mt-5 grid gap-y-5">
        {brief.sections.map((s) => (
          <section key={s.category}>
            <h3 className="mb-2 border-b border-line pb-1 text-14 font-semibold">{s.title}</h3>
            <dl className="space-y-1.5 text-13">
              {s.rows.map((r, i) => (
                <div key={i} className="grid grid-cols-[minmax(7rem,38%)_1fr] gap-3">
                  <dt className="text-muted">{r.label}</dt>
                  <dd className="min-w-0">
                    {r.values.length === 0 && r.open.length === 0 ? (
                      onFill ? (
                        <FillIn label={r.label} onSave={(text) => keep(onFill(s.category, r.field, text))} />
                      ) : (
                        <span className="tbc">{TBC}</span>
                      )
                    ) : (
                      <ul>
                        {r.values.map((v, k) =>
                          onSelectItem ? (
                            <li key={k}>
                              <button type="button" id={`brief-${r.itemIds[k]}`} className={`min-h-6 text-left hover:underline ${filled === r.itemIds[k] ? "rise" : ""}`} onClick={() => onSelectItem(r.itemIds[k])}>
                                {v}
                                {filled === r.itemIds[k] && <Check size={14} aria-hidden className="draw ml-1 inline text-confirmed" />}
                              </button>
                            </li>
                          ) : (
                            <li key={k}>{v}</li>
                          ),
                        )}
                        {r.open.map((o) => (
                          <li key={o.itemId}>{onFillOpen ? <FillIn label={r.label} open={o} onSave={(text) => keep(onFillOpen(o.itemId, text))} /> : <>{o.value}<span className="text-unclear italic"> · to confirm: {o.confirm}</span></>}</li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {brief.exclusions.length > 0 && <ExclusionsSection exclusions={brief.exclusions} onDecide={onDecide} />}
      </div>
    </article>
  );
}

function Stamp({ version, press }: { version: BriefVersion; press: boolean }) {
  const first = useFirst(version, "stamp");
  return <span className={`stamp float-right ml-4 text-confirmed ${press && first ? "stamp-press" : ""}`}>Agreed v{version.v}</span>;
}

/** "To be confirmed", or an Unclear value, that turns into a field. Enter saves, Escape leaves it as it was. */
function FillIn(props: { label: string; open?: OpenPoint; onSave: (text: string) => string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <Morph id={open ? "field" : "button"}>
      <FillInParts key="parts" {...props} isOpen={open} setOpen={setOpen} />
    </Morph>
  );
}

function FillInParts({ label, open: point, onSave, isOpen: open, setOpen }: { label: string; open?: OpenPoint; onSave: (text: string) => string | null; isOpen: boolean; setOpen: (o: boolean) => void }) {
  const start = point?.edit ?? "";
  const [text, setText] = useState(start);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    setText(start);
    requestAnimationFrame(() => button.current?.focus());
  };

  if (!open && point)
    return (
      <button ref={button} type="button" onClick={() => setOpen(true)} aria-label={`Unclear, fill in: ${label}: ${openText(point)}`} title="Not final. Fill in the answer" className="group min-h-6 text-left">
        <span className="border-b border-dashed border-unclear-solid group-hover:border-accent">{point.value}</span>
        <span className="text-unclear"> · to confirm: {point.confirm}</span> <Pencil size={11} aria-hidden className="inline text-muted" />
      </button>
    );
  if (!open) {
    return (
      <button ref={button} type="button" onClick={() => setOpen(true)} aria-label={`${TBC}, fill in: ${label}`} title="Fill this in yourself" className="tbc inline-flex min-h-6 items-center gap-1.5 hover:border-accent hover:text-fg">
        {TBC} <Pencil size={11} aria-hidden />
      </button>
    );
  }
  return (
    <form
      data-inline-edit
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        const id = onSave(text);
        // This field makes way for the answer: focus moves there, so the keyboard keeps its place.
        if (id) requestAnimationFrame(() => document.getElementById(`brief-${id}`)?.focus());
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <Input autoFocus aria-label={label} value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="What was agreed" className="min-w-0 flex-1" />
      <IconButton type="submit" small label={`Save: ${label}`} hint="Save" disabled={!text.trim()}>
        <Check size={16} aria-hidden />
      </IconButton>
      <IconButton small label={`Cancel: ${label}`} hint="Cancel" onClick={close}>
        <X size={16} aria-hidden />
      </IconButton>
    </form>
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
