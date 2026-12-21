"use client";

import { Check, Pencil, Plus, Quote, Trash2, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CATEGORY_NAMES, CATEGORY_ORDER, LABEL_NAMES } from "@/lib/categories";
import { LABELS } from "@/lib/schemas";
import type { Category, Label, ReviewItem } from "@/lib/types";
import { LABEL_META } from "./LabelBadge";

interface Props {
  items: ReviewItem[];
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  updateItem: (id: string, patch: Partial<Pick<ReviewItem, "text" | "label">>) => void;
  deleteItem: (id: string) => void;
  addItem: (c: Category, l: Label, text: string) => string | null;
  onToast: (msg: string) => void;
}

const SOURCE_TAG: Record<ReviewItem["source"], string> = {
  model: "AI",
  rules: "Rule",
  checklist: "Checklist",
  user: "Added by you",
};

export function ReviewPane({ items, activeId, setActiveId, updateItem, deleteItem, addItem, onToast }: Props) {
  // Stagger the entrance only on the first render of a review, not for later edits.
  const [initial, setInitial] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setInitial(false), 900);
    return () => clearTimeout(t);
  }, []);
  let index = 0;

  return (
    <section aria-label="Review" className="space-y-7">
      {CATEGORY_ORDER.map((cat) => {
        const inCat = items.filter((i) => i.category === cat);
        return (
          <div key={cat} role="group" aria-labelledby={`cat-${cat}`}>
            <div className="mb-1 flex items-baseline gap-3 border-b border-rule pb-1">
              <h3 id={`cat-${cat}`} className="font-serif text-lg">
                {CATEGORY_NAMES[cat]}
              </h3>
              <span className="font-mono text-xs text-ink-3">{inCat.length}</span>
            </div>
            <ul className="divide-y divide-rule/70">
              {inCat.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  delay={initial ? Math.min(index++ * 30, 600) : 0}
                  active={activeId === item.id}
                  setActiveId={setActiveId}
                  updateItem={updateItem}
                  deleteItem={(id) => {
                    deleteItem(id);
                    onToast("Point deleted");
                  }}
                />
              ))}
            </ul>
            <AddItem category={cat} addItem={addItem} />
          </div>
        );
      })}
    </section>
  );
}

function ItemRow({
  item,
  active,
  delay,
  setActiveId,
  updateItem,
  deleteItem,
}: {
  item: ReviewItem;
  active: boolean;
  delay: number;
  setActiveId: (id: string | null) => void;
  updateItem: Props["updateItem"];
  deleteItem: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const meta = LABEL_META[item.label];
  const fromReply = item.origin === "reply";

  const save = () => {
    const t = draft.trim();
    if (t && t !== item.text) updateItem(item.id, { text: t });
    setEditing(false);
  };

  return (
    <li
      id={`item-${item.id}`}
      tabIndex={-1}
      className={`rise group relative flex gap-3 py-3 pl-3 transition-colors duration-200 ${active ? meta.wash : ""}`}
      style={{ animationDelay: `${delay}ms` }}
      onMouseEnter={() => setActiveId(item.id)}
      onMouseLeave={() => setActiveId(null)}
      onFocus={() => setActiveId(item.id)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setActiveId(null);
      }}
    >
      <span aria-hidden className={`absolute left-0 top-3 bottom-3 w-[2px] rounded transition-colors duration-300 ${meta.bar}`} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <LabelSelect label={item.label} onChange={(l) => updateItem(item.id, { label: l })} itemText={item.text} />
          <span className="font-mono text-[0.68rem] uppercase tracking-wider text-ink-3">
            {SOURCE_TAG[item.source]}
            {fromReply ? " · from client reply" : ""}
          </span>
          {item.quoteVerified === false && (
            <span className="inline-flex items-center gap-1 rounded-sm border border-unclear px-1.5 py-px text-[0.7rem] font-medium text-unclear">
              <TriangleAlert size={12} aria-hidden /> Quote not found, please check
            </span>
          )}
        </div>

        {editing ? (
          <form
            className="mt-1.5 flex items-start gap-2"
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
          <p className="mt-1 text-[0.97rem] leading-snug">{item.text}</p>
        )}

        {item.quote && item.label !== "missing" && (
          <p className="mt-1.5 flex items-start gap-1.5 font-mono text-[0.78rem] leading-relaxed text-ink-2">
            <Quote size={12} aria-hidden className="mt-1 shrink-0 text-ink-3" />
            <span>
              <span className="sr-only">Quoted from the {fromReply ? "client reply" : "request"}: </span>“{item.quote}”
            </span>
          </p>
        )}
        {item.reason && <p className="mt-1 text-[0.83rem] text-ink-2">{item.reason}</p>}
      </div>

      <div className="flex shrink-0 items-start gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
        <button
          type="button"
          onClick={() => {
            setDraft(item.text);
            setEditing(true);
          }}
          className="rounded p-1.5 text-ink-3 hover:bg-paper-3 hover:text-ink"
          aria-label={`Edit: ${item.text}`}
        >
          <Pencil size={15} aria-hidden />
        </button>
        <button type="button" onClick={() => deleteItem(item.id)} className="rounded p-1.5 text-ink-3 hover:bg-paper-3 hover:text-missing" aria-label={`Delete: ${item.text}`}>
          <Trash2 size={15} aria-hidden />
        </button>
      </div>
    </li>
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

function AddItem({ category, addItem }: { category: Category; addItem: Props["addItem"] }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [label, setLabel] = useState<Label>("confirmed");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 inline-flex items-center gap-1 rounded px-1 py-1 text-xs text-ink-3 hover:text-ink"
        aria-label={`Add a point to ${CATEGORY_NAMES[category]}`}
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
        if (addItem(category, label, text)) {
          setText("");
          setOpen(false);
        }
      }}
    >
      <label className="sr-only" htmlFor={`add-${category}`}>
        New point for {CATEGORY_NAMES[category]}
      </label>
      <input
        ref={inputRef}
        id={`add-${category}`}
        value={text}
        maxLength={400}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        placeholder="e.g. Five pages: home, menu, about, order, contact"
        className="min-w-[12rem] flex-1 rounded-sm border border-rule-strong bg-paper px-2 py-1.5 text-sm"
      />
      <label className="sr-only" htmlFor={`add-label-${category}`}>
        Label
      </label>
      <select
        id={`add-label-${category}`}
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
      <button type="submit" disabled={!text.trim()} className="rounded-sm bg-ink px-3 py-1.5 text-sm text-paper disabled:opacity-40">
        Add
      </button>
      <button type="button" onClick={() => setOpen(false)} className="px-2 py-1.5 text-sm text-ink-2">
        Cancel
      </button>
    </form>
  );
}
