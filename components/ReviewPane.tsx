"use client";

import { Check, ChevronDown, CornerDownRight, Pencil, Plus, RotateCcw, Trash2, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CATEGORY_NAMES, CATEGORY_ORDER, LABEL_NAMES } from "@/lib/categories";
import { messageNumber } from "@/lib/thread";
import { priorityOf } from "@/lib/questions";
import { CATEGORIES, LABELS } from "@/lib/schemas";
import type { Category, Label, ProjectType, ReviewItem } from "@/lib/types";
import { needsCheck } from "@/lib/confidence";
import { CheckBadge } from "./CheckBadge";
import { LABEL_META } from "./LabelBadge";
import { Badge } from "./ui/bits";
import { Button, IconButton } from "./ui/button";
import { Checkbox, Input, Select, Textarea } from "./ui/field";
import { Segmented } from "./ui/segmented";
import { LABEL_MEANING } from "./ReadinessMeter";

interface Props {
  items: ReviewItem[];
  projectType: ProjectType;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  updateItem: (id: string, patch: Partial<Pick<ReviewItem, "text" | "label">>) => void;
  deleteItem: (id: string) => void;
  resetItem: (id: string) => void;
  confirmCheck: (id: string) => void;
  /** Flagged points at the top of each group. */
  checkFirst: boolean;
  setCheckFirst: (v: boolean) => void;
  addItem: (c: Category, l: Label, text: string) => string | null;
  onToast: (msg: string) => void;
  /** The point whose changes the guided demo outlines. */
  spotlight?: string;
}

type GroupBy = "status" | "topic";

/** Read in this order: what to ask first, then what to check, then what is settled. */
const STATUS_ORDER: Label[] = ["missing", "unclear", "confirmed"];

const SOURCE_TITLE: Record<ReviewItem["source"], string> = {
  model: "Found by the AI",
  rules: "Found by a rule (dates, amounts, vague words)",
  checklist: "From the project-type checklist",
  user: "Added by you",
};

const SOURCE_TAG: Record<Exclude<ReviewItem["source"], "user">, string> = { model: "AI", rules: "rule", checklist: "checklist" };

export function ReviewPane(props: Props) {
  const { items, projectType, checkFirst, setCheckFirst } = props;
  const [groupBy, setGroupBy] = useState<GroupBy>("status");
  // Stagger the entrance only on the first render of a review, not for later edits.
  const [initial, setInitial] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setInitial(false), 900);
    return () => clearTimeout(t);
  }, []);
  let index = 0;
  const nextDelay = () => (initial ? Math.min(index++ * 30, 600) : 0);

  const catRank = (c: Category) => CATEGORY_ORDER.indexOf(c);
  const toCheck = items.filter(needsCheck).length;
  const flaggedFirst = (a: ReviewItem, b: ReviewItem) => (checkFirst ? Number(needsCheck(b)) - Number(needsCheck(a)) : 0);
  const blocks = (i: ReviewItem) => i.label !== "confirmed" && priorityOf(i, projectType) === 1;

  return (
    <section aria-label="Review" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-16 font-semibold">Points</h2>
        <Segmented
          label="Group points by"
          value={groupBy}
          onChange={setGroupBy}
          options={[
            { value: "status", label: "By status" },
            { value: "topic", label: "By topic" },
          ]}
        />
        {toCheck > 0 && (
          <label className="flex w-full cursor-pointer items-center gap-2 text-13">
            <Checkbox checked={checkFirst} onChange={(e) => setCheckFirst(e.target.checked)} />
            Show points to check first
          </label>
        )}
      </div>

      {groupBy === "status"
        ? STATUS_ORDER.map((label) => {
            const inGroup = items
              .filter((i) => i.label === label)
              .sort((a, b) => flaggedFirst(a, b) || Number(blocks(b)) - Number(blocks(a)) || priorityOf(a, projectType) - priorityOf(b, projectType) || catRank(a.category) - catRank(b.category));
            const { Icon, text } = LABEL_META[label];
            return (
              <div key={label} id={`status-${label}`} role="group" aria-labelledby={`status-h-${label}`} className="scroll-mt-40 md:scroll-mt-28">
                <div className="mb-3">
                  <h3 id={`status-h-${label}`} className={`flex items-center gap-2 text-16 font-semibold ${text}`}>
                    <Icon size={16} aria-hidden strokeWidth={2.2} />
                    {LABEL_MEANING[label].title}
                    <span className="font-mono text-13 font-normal text-muted">{inGroup.length}</span>
                  </h3>
                  <p className="mt-0.5 text-13 text-muted">{LABEL_MEANING[label].long}</p>
                </div>
                {inGroup.length === 0 ? (
                  <p className="py-3 text-13 text-muted">None.</p>
                ) : (
                  <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                    {inGroup.map((item) => (
                      <ItemRow key={item.id} {...props} item={item} view="status" blocksQuote={blocks(item)} delay={nextDelay()} />
                    ))}
                  </ul>
                )}
                <AddItem label={label} addItem={props.addItem} />
              </div>
            );
          })
        : CATEGORY_ORDER.map((cat) => {
            const inCat = items.filter((i) => i.category === cat).sort(flaggedFirst);
            return (
              <div key={cat} role="group" aria-labelledby={`cat-${cat}`}>
                <div className="mb-3 flex items-baseline gap-2">
                  <h3 id={`cat-${cat}`} className="text-16 font-semibold">
                    {CATEGORY_NAMES[cat]}
                  </h3>
                  <span className="font-mono text-13 text-muted">{inCat.length}</span>
                </div>
                <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                  {inCat.map((item) => (
                    <ItemRow key={item.id} {...props} item={item} view="topic" blocksQuote={blocks(item)} delay={nextDelay()} />
                  ))}
                </ul>
                <AddItem category={cat} addItem={props.addItem} />
              </div>
            );
          })}
    </section>
  );
}

function ItemRow({
  item,
  view,
  blocksQuote,
  activeId,
  delay,
  setActiveId,
  updateItem,
  deleteItem,
  resetItem,
  confirmCheck,
  onToast,
  spotlight,
}: Props & { item: ReviewItem; view: GroupBy; blocksQuote: boolean; delay: number }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const meta = LABEL_META[item.label];
  const active = activeId === item.id;
  const fromReply = item.origin === "reply";
  // Always shown, however short: without it a point looks like something the app made up.
  const showQuote = item.quote && item.label !== "missing";
  const quotedFrom = fromReply ? "the client reply" : item.messageId ? `message ${messageNumber(item.messageId)}` : item.origin === "later" ? "a later message" : "the request";

  const save = () => {
    const t = draft.trim();
    if (t && t !== item.text) updateItem(item.id, { text: t });
    setEditing(false);
  };

  const details: string[] = [];
  if (view === "status") details.push(CATEGORY_NAMES[item.category]);
  if (item.source !== "user") details.push(item.origin === "later" ? "after the agreement" : SOURCE_TAG[item.source]);
  const from = item.changedFrom;
  const changeNote = from
    ? from.label !== item.label
      ? `Edited by you · was ${LABEL_NAMES[from.label].toLowerCase()}`
      : "Edited by you"
    : null;

  return (
    <li
      id={`item-${item.id}`}
      tabIndex={-1}
      title={SOURCE_TITLE[item.source]}
      className={`rise group relative flex gap-3 max-md:flex-col max-md:gap-1.5 px-4 py-3 transition-colors ${active ? meta.tint : ""}`}
      style={{ animationDelay: `${delay}ms` }}
      onMouseEnter={() => setActiveId(item.id)}
      onMouseLeave={() => setActiveId(null)}
      onFocus={() => setActiveId(item.id)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setActiveId(null);
      }}
    >
      <div className="min-w-0 flex-1">
        {view === "topic" && (
          <div className="mb-1">
            <LabelSelect label={item.label} onChange={(l) => updateItem(item.id, { label: l })} itemText={item.text} />
          </div>
        )}

        {editing ? (
          <form
            className="flex items-start gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <label className="sr-only" htmlFor={`edit-${item.id}`}>
              Edit point
            </label>
            <Textarea
              id={`edit-${item.id}`}
              autoFocus
              rows={2}
              value={draft}
              maxLength={400}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  save();
                }
                if (e.key === "Escape") {
                  setDraft(item.text);
                  setEditing(false);
                }
              }}
                          />
            <IconButton type="submit" small label="Save edit">
              <Check size={16} aria-hidden />
            </IconButton>
            <IconButton
              small
              label="Cancel edit"
              onClick={() => {
                setDraft(item.text);
                setEditing(false);
              }}
            >
              <X size={16} aria-hidden />
            </IconButton>
          </form>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-2 text-14 font-medium">
            <span>{item.text}</span>
            {blocksQuote && (
              <Badge tone="missing">Blocks quote</Badge>
            )}
          </p>
        )}

        {/* The analysis' reason no longer applies once the user has changed the label. */}
        {item.reason && (!from || from.label === item.label) && <p className="mt-0.5 text-13 text-muted">{item.reason}</p>}

        {showQuote && (
          <p className="mt-1.5 flex items-start gap-1.5 font-mono text-12 text-muted">
            <CornerDownRight size={13} aria-hidden className="mt-px shrink-0" />
            <span>
              <span className="font-sans">{item.quoteVerified === false ? "The AI’s quote:" : `Quoted from ${quotedFrom}:`}</span> “{item.quote}”
            </span>
          </p>
        )}

        {item.history && (
          <p className={`mt-1.5 flex flex-wrap items-center gap-x-1.5 text-12 text-muted ${spotlight === item.id ? "my-3 rounded-control bg-accent-tint px-2 py-1.5 outline-2 outline-accent" : ""}`}>
            <span className="sr-only">Changed over time: </span>
            {[...item.history, { quote: item.quote ?? item.text, messageId: item.messageId }].map((h, n) => (
              <span key={n} className={n === item.history!.length ? "text-fg" : ""}>
                {n > 0 && <span aria-hidden>→ </span>}
                <span className="font-mono">“{h.quote}”</span>
                {h.messageId && ` (message ${messageNumber(h.messageId)})`}
              </span>
            ))}
          </p>
        )}

        {item.quoteVerified === false && (
          <p className="mt-1.5">
            <Badge tone="unclear">
              <TriangleAlert size={12} aria-hidden /> Quote not found, please check
            </Badge>
          </p>
        )}

        {changeNote && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-12">
            <Badge>{changeNote}</Badge>
            <button
              type="button"
              onClick={() => {
                resetItem(item.id);
                onToast("Point reset to the analysis");
              }}
              className="inline-flex items-center gap-1 rounded-control px-1 py-px text-muted underline decoration-field underline-offset-2 hover:text-fg"
              aria-label={`Reset to the analysis: ${item.text}`}
            >
              <RotateCcw size={11} aria-hidden /> Reset
            </button>
          </p>
        )}

        <p className="mt-1 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-12 text-muted">
          {needsCheck(item) && <CheckBadge item={item} onConfirm={() => confirmCheck(item.id)} />}
          {item.source === "user" && <Badge>Added by you</Badge>}
          {details.join(" · ")}
        </p>
      </div>

      <div className="row-actions flex shrink-0 items-start gap-0.5 max-md:-ml-1">
        {view === "status" && !editing && <LabelSelect label={item.label} onChange={(l) => updateItem(item.id, { label: l })} itemText={item.text} />}
        <IconButton
          small
          label={`Edit: ${item.text}`}
          hint="Edit"
          onClick={() => {
            setDraft(item.text);
            setEditing(true);
          }}
        >
          <Pencil size={15} aria-hidden />
        </IconButton>
        <IconButton
          small
          variant="destructive"
          label={`Delete: ${item.text}`}
          hint="Delete"
          onClick={() => {
            deleteItem(item.id);
            onToast("Point deleted");
          }}
        >
          <Trash2 size={15} aria-hidden />
        </IconButton>
      </div>
    </li>
  );
}

/** Change a point's label. Also shows it, so it carries the label's own colour. */
function LabelSelect({ label, onChange, itemText }: { label: Label; onChange: (l: Label) => void; itemText: string }) {
  const { text, tint } = LABEL_META[label];
  return (
    <span className={`relative inline-flex h-7 items-center rounded-full ${tint} ${text}`}>
      <select
        value={label}
        onChange={(e) => onChange(e.target.value as Label)}
        aria-label={`Label for: ${itemText}`}
        className="h-full appearance-none rounded-full bg-transparent pl-2.5 pr-6 text-12 font-medium"
      >
        {LABELS.map((l) => (
          <option key={l} value={l} className="bg-surface text-fg">
            {LABEL_NAMES[l]}
          </option>
        ))}
      </select>
      <ChevronDown size={12} aria-hidden className="pointer-events-none absolute right-2" />
    </span>
  );
}

/** Add a point. In the status view the label is fixed and the topic is chosen; in the topic view, the reverse. */
function AddItem({ category, label: fixedLabel, addItem }: { category?: Category; label?: Label; addItem: Props["addItem"] }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [label, setLabel] = useState<Label>(fixedLabel ?? "confirmed");
  const [cat, setCat] = useState<Category>(category ?? "deliverables");
  const inputRef = useRef<HTMLInputElement>(null);
  const key = category ?? fixedLabel ?? "x";
  const where = category ? CATEGORY_NAMES[category] : LABEL_NAMES[fixedLabel ?? "confirmed"];

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} className="-ml-2.5 mt-1" aria-label={`Add point to ${where}`}>
        <Plus size={13} aria-hidden /> Add point
      </Button>
    );
  }
  return (
    <form
      className="rise mt-2 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (addItem(cat, label, text)) {
          setText("");
          setOpen(false);
        }
      }}
    >
      <label className="sr-only" htmlFor={`add-${key}`}>
        New point for {where}
      </label>
      <Input
        ref={inputRef}
        id={`add-${key}`}
        value={text}
        maxLength={400}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        placeholder="e.g. Five pages: home, menu, about, order, contact"
        className="min-w-48 flex-1"
      />
      {category ? (
        <>
          <label className="sr-only" htmlFor={`add-label-${key}`}>
            Label
          </label>
          <Select
            id={`add-label-${key}`}
            value={label}
            onChange={(e) => setLabel(e.target.value as Label)}
            className="h-9"
          >
            {LABELS.map((l) => (
              <option key={l} value={l}>
                {LABEL_NAMES[l]}
              </option>
            ))}
          </Select>
        </>
      ) : (
        <>
          <label className="sr-only" htmlFor={`add-cat-${key}`}>
            Topic
          </label>
          <Select
            id={`add-cat-${key}`}
            value={cat}
            onChange={(e) => setCat(e.target.value as Category)}
            className="h-9"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_NAMES[c]}
              </option>
            ))}
          </Select>
        </>
      )}
      <Button variant="primary" type="submit" disabled={!text.trim()}>
        Add
      </Button>
      <Button variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}
