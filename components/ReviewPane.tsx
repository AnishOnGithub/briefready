"use client";

import { Check, CornerDownRight, Pencil, Plus, RotateCcw, Trash2, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CATEGORY_NAMES, CATEGORY_ORDER, LABEL_NAMES } from "@/lib/categories";
import { priorityOf } from "@/lib/questions";
import { CATEGORIES, LABELS } from "@/lib/schemas";
import type { Category, Label, ProjectType, ReviewItem } from "@/lib/types";
import { LABEL_META } from "./LabelBadge";
import { LABEL_MEANING } from "./ReadinessMeter";

interface Props {
  items: ReviewItem[];
  projectType: ProjectType;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  updateItem: (id: string, patch: Partial<Pick<ReviewItem, "text" | "label">>) => void;
  deleteItem: (id: string) => void;
  resetItem: (id: string) => void;
  addItem: (c: Category, l: Label, text: string) => string | null;
  onToast: (msg: string) => void;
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

export function ReviewPane(props: Props) {
  const { items, projectType } = props;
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
  const blocks = (i: ReviewItem) => i.label !== "confirmed" && priorityOf(i, projectType) === 1;

  return (
    <section aria-label="Review" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-2">Hover a point to see its words in the request. Change anything you disagree with.</p>
        <div role="radiogroup" aria-label="Group points by" className="flex rounded-sm border border-rule-strong text-xs">
          {(["status", "topic"] as GroupBy[]).map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={groupBy === g}
              onClick={() => setGroupBy(g)}
              className={`px-2.5 py-1 ${groupBy === g ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"}`}
            >
              By {g}
            </button>
          ))}
        </div>
      </div>

      {groupBy === "status"
        ? STATUS_ORDER.map((label) => {
            const inGroup = items
              .filter((i) => i.label === label)
              .sort((a, b) => Number(blocks(b)) - Number(blocks(a)) || priorityOf(a, projectType) - priorityOf(b, projectType) || catRank(a.category) - catRank(b.category));
            const { Icon, text } = LABEL_META[label];
            return (
              <div key={label} id={`status-${label}`} role="group" aria-labelledby={`status-h-${label}`} className="scroll-mt-16">
                <div className="mb-1 border-b border-rule pb-2">
                  <h3 id={`status-h-${label}`} className={`flex items-center gap-2 font-serif text-xl ${text}`}>
                    <Icon size={18} aria-hidden strokeWidth={2.2} />
                    {LABEL_MEANING[label].title}
                    <span className="font-sans text-sm font-normal text-ink-3">{inGroup.length}</span>
                  </h3>
                  <p className="mt-0.5 text-sm text-ink-2">{LABEL_MEANING[label].long}</p>
                </div>
                {inGroup.length === 0 ? (
                  <p className="py-3 text-sm text-ink-3">None.</p>
                ) : (
                  <ul className="divide-y divide-rule/70">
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
            const inCat = items.filter((i) => i.category === cat);
            return (
              <div key={cat} role="group" aria-labelledby={`cat-${cat}`}>
                <div className="mb-1 flex items-baseline gap-3 border-b border-rule pb-1">
                  <h3 id={`cat-${cat}`} className="font-serif text-lg">
                    {CATEGORY_NAMES[cat]}
                  </h3>
                  <span className="text-xs text-ink-3">{inCat.length}</span>
                </div>
                <ul className="divide-y divide-rule/70">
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
  onToast,
}: Props & { item: ReviewItem; view: GroupBy; blocksQuote: boolean; delay: number }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const meta = LABEL_META[item.label];
  const active = activeId === item.id;
  const fromReply = item.origin === "reply";
  // A one- or two-word quote that the point already says adds nothing; longer quotes show where it came from.
  const showQuote =
    item.quote && item.label !== "missing" && !(item.quote.trim().split(/\s+/).length <= 2 && item.text.toLowerCase().includes(item.quote.toLowerCase()));

  const save = () => {
    const t = draft.trim();
    if (t && t !== item.text) updateItem(item.id, { text: t });
    setEditing(false);
  };

  const details: string[] = [];
  if (view === "status") details.push(CATEGORY_NAMES[item.category]);
  if (fromReply) details.push("from client reply");
  if (item.source === "user") details.push("added by you");
  const from = item.changedFrom;
  const changeNote = from
    ? from.label !== item.label
      ? `Changed by you · was ${LABEL_NAMES[from.label].toLowerCase()}`
      : "Edited by you"
    : null;

  return (
    <li
      id={`item-${item.id}`}
      tabIndex={-1}
      title={SOURCE_TITLE[item.source]}
      className={`rise group relative flex gap-3 py-3 pl-3 pr-1 transition-colors duration-200 ${active ? meta.wash : ""}`}
      style={{ animationDelay: `${delay}ms` }}
      onMouseEnter={() => setActiveId(item.id)}
      onMouseLeave={() => setActiveId(null)}
      onFocus={() => setActiveId(item.id)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setActiveId(null);
      }}
    >
      <span aria-hidden className={`absolute left-0 top-3 bottom-3 w-[3px] rounded transition-colors duration-300 ${meta.bar}`} />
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
            <textarea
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
              className="w-full resize-y rounded-sm border border-ink bg-paper px-2 py-1 text-[0.95rem]"
            />
            <button type="submit" className="rounded p-1.5 text-confirmed hover:bg-paper-3" aria-label="Save edit">
              <Check size={16} aria-hidden />
            </button>
            <button
              type="button"
              className="rounded p-1.5 text-ink-3 hover:bg-paper-3"
              aria-label="Cancel edit"
              onClick={() => {
                setDraft(item.text);
                setEditing(false);
              }}
            >
              <X size={16} aria-hidden />
            </button>
          </form>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-2 text-[1rem] leading-snug">
            <span>{item.text}</span>
            {blocksQuote && (
              <span className="rounded-sm bg-missing-wash px-1.5 py-px text-[0.7rem] font-semibold uppercase tracking-wide text-missing">Blocks quote</span>
            )}
          </p>
        )}

        {/* The analysis' reason no longer applies once the user has changed the label. */}
        {item.reason && (!from || from.label === item.label) && <p className="mt-0.5 text-sm leading-snug text-ink-2">{item.reason}</p>}

        {showQuote && (
          <p className="mt-1 flex items-start gap-1 text-sm italic text-ink-3">
            <CornerDownRight size={13} aria-hidden className="relative top-[3px] shrink-0" />
            <span>
              <span className="sr-only">Quoted from the {fromReply ? "client reply" : "request"}: </span>“{item.quote}”
            </span>
          </p>
        )}

        {item.quoteVerified === false && (
          <p className="mt-1 inline-flex items-center gap-1 rounded-sm border border-unclear px-1.5 py-px text-[0.72rem] font-medium text-unclear">
            <TriangleAlert size={12} aria-hidden /> Quote not found, please check
          </p>
        )}

        {changeNote && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
            <span className="rounded-sm border border-dashed border-rule-strong px-1.5 py-px font-medium text-ink-2">{changeNote}</span>
            <button
              type="button"
              onClick={() => {
                resetItem(item.id);
                onToast("Point reset to the analysis");
              }}
              className="inline-flex items-center gap-1 rounded px-1 py-px text-ink-2 underline decoration-rule-strong underline-offset-2 hover:text-ink"
              aria-label={`Reset to the analysis: ${item.text}`}
            >
              <RotateCcw size={11} aria-hidden /> Reset
            </button>
          </p>
        )}

        {details.length > 0 && <p className="mt-1 text-xs text-ink-3">{details.join(" · ")}</p>}
      </div>

      <div className="flex shrink-0 items-start gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
        {view === "status" && <MoveSelect label={item.label} onChange={(l) => updateItem(item.id, { label: l })} itemText={item.text} />}
        <button
          type="button"
          onClick={() => {
            setDraft(item.text);
            setEditing(true);
          }}
          className="rounded p-1.5 text-ink-3 hover:bg-paper-3 hover:text-ink"
          aria-label={`Edit: ${item.text}`}
          title="Edit"
        >
          <Pencil size={15} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => {
            deleteItem(item.id);
            onToast("Point deleted");
          }}
          className="rounded p-1.5 text-ink-3 hover:bg-paper-3 hover:text-missing"
          aria-label={`Delete: ${item.text}`}
          title="Delete"
        >
          <Trash2 size={15} aria-hidden />
        </button>
      </div>
    </li>
  );
}

/** Quiet "move to" control used in the status view, where the section already shows the label. */
function MoveSelect({ label, onChange, itemText }: { label: Label; onChange: (l: Label) => void; itemText: string }) {
  return (
    <select
      value={label}
      onChange={(e) => onChange(e.target.value as Label)}
      aria-label={`Label for: ${itemText}`}
      title="Change label"
      className="mr-1 cursor-pointer rounded-sm border border-rule-strong bg-paper py-1 pl-1.5 pr-1 text-xs text-ink-2 hover:text-ink"
    >
      {LABELS.map((l) => (
        <option key={l} value={l}>
          {l === label ? LABEL_NAMES[l] : `Move to ${LABEL_NAMES[l].toLowerCase()}`}
        </option>
      ))}
    </select>
  );
}

function LabelSelect({ label, onChange, itemText }: { label: Label; onChange: (l: Label) => void; itemText: string }) {
  const { Icon, text, border } = LABEL_META[label];
  return (
    <span className={`relative inline-flex items-center gap-1 rounded-full border ${border} py-0.5 pl-1.5 pr-1 transition-colors duration-300 ${text}`}>
      <Icon size={14} aria-hidden strokeWidth={2.2} />
      <select
        value={label}
        onChange={(e) => onChange(e.target.value as Label)}
        aria-label={`Label for: ${itemText}`}
        className={`cursor-pointer appearance-none bg-transparent pr-3 text-xs font-semibold ${text} focus:outline-none`}
      >
        {LABELS.map((l) => (
          <option key={l} value={l} className="text-ink">
            {LABEL_NAMES[l]}
          </option>
        ))}
      </select>
      <span aria-hidden className="pointer-events-none absolute right-1.5 text-[0.55rem]">
        ▾
      </span>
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 inline-flex items-center gap-1 rounded px-1 py-1 text-xs text-ink-3 hover:text-ink"
        aria-label={`Add a point to ${where}`}
      >
        <Plus size={13} aria-hidden /> Add point
      </button>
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
      <input
        ref={inputRef}
        id={`add-${key}`}
        value={text}
        maxLength={400}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        placeholder="e.g. Five pages: home, menu, about, order, contact"
        className="min-w-[12rem] flex-1 rounded-sm border border-rule-strong bg-paper px-2 py-1.5 text-sm"
      />
      {category ? (
        <>
          <label className="sr-only" htmlFor={`add-label-${key}`}>
            Label
          </label>
          <select
            id={`add-label-${key}`}
            value={label}
            onChange={(e) => setLabel(e.target.value as Label)}
            className="rounded-sm border border-rule-strong bg-paper px-2 py-1.5 text-sm"
          >
            {LABELS.map((l) => (
              <option key={l} value={l}>
                {LABEL_NAMES[l]}
              </option>
            ))}
          </select>
        </>
      ) : (
        <>
          <label className="sr-only" htmlFor={`add-cat-${key}`}>
            Topic
          </label>
          <select
            id={`add-cat-${key}`}
            value={cat}
            onChange={(e) => setCat(e.target.value as Category)}
            className="rounded-sm border border-rule-strong bg-paper px-2 py-1.5 text-sm"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_NAMES[c]}
              </option>
            ))}
          </select>
        </>
      )}
      <button type="submit" disabled={!text.trim()} className="rounded-sm bg-ink px-3 py-1.5 text-sm text-paper disabled:opacity-40">
        Add
      </button>
      <button type="button" onClick={() => setOpen(false)} className="px-2 py-1.5 text-sm text-ink-2">
        Cancel
      </button>
    </form>
  );
}
