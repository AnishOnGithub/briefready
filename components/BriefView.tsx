"use client";

import { Check, Pencil, X } from "lucide-react";
import { useRef, useState } from "react";
import { BRIEF_NOTE, TBC, type DraftBrief } from "@/lib/brief";
import { useFirst } from "@/lib/motion";
import { openText, type OpenPoint } from "@/lib/open-point";
import type { BriefVersion, Category } from "@/lib/types";
import { ExclusionsSection, type Decide } from "./ExclusionsSection";
import { Badge } from "./ui/bits";
import { IconButton } from "./ui/button";
import { Input } from "./ui/field";
import { Morph } from "./ui/flip";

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
