"use client";

import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { LABEL_NAMES } from "@/lib/categories";
import { pulse, scrollBehavior } from "@/lib/motion";
import type { Label, ReviewItem, VagueTerm } from "@/lib/types";

export interface Mark {
  start: number;
  end: number;
  itemId: string;
  label: Label;
  text: string;
  quote: string;
  /** Said instead of the label, for highlights that are not review points. */
  says?: string;
  /** Drawn from left to right, this many ms from now. */
  sweepAt?: number;
  /** The colour it had before this review: the rules' label, or null for none. */
  was?: Label | null;
}

interface Piece {
  text: string;
  mark?: Mark;
  vague?: VagueTerm;
}

/** Split the text into lines of pieces, each piece with at most one item mark and a vague flag. */
export function buildLines(text: string, marks: Mark[], vague: VagueTerm[], activeId: string | null): Piece[][] {
  const cuts = new Set<number>([0, text.length]);
  for (const m of marks) {
    cuts.add(Math.max(0, Math.min(text.length, m.start)));
    cuts.add(Math.max(0, Math.min(text.length, m.end)));
  }
  for (const v of vague) {
    cuts.add(v.span.start);
    cuts.add(v.span.end);
  }
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") cuts.add(i).add(i + 1);
  const points = [...cuts].sort((a, b) => a - b);

  const lines: Piece[][] = [[]];
  for (let k = 0; k < points.length - 1; k++) {
    const a = points[k];
    const b = points[k + 1];
    const chunk = text.slice(a, b);
    if (chunk === "\n") {
      lines.push([]);
      continue;
    }
    const covering = marks.filter((m) => m.start <= a && m.end >= b);
    // Active item wins; otherwise the most specific (shortest) mark.
    const mark = covering.find((m) => m.itemId === activeId) ?? covering.sort((x, y) => x.end - x.start - (y.end - y.start))[0];
    const v = vague.find((x) => x.span.start <= a && x.span.end >= b);
    lines[lines.length - 1].push({ text: chunk, mark, vague: v });
  }
  return lines;
}

/** How far apart highlights start while a text is being read, and how many are drawn one by one. */
const READ_STEP = 200;
const READ_MAX = 12;
export const reading = (marks: Mark[]): Mark[] => [...marks].sort((a, b) => a.start - b.start).map((m, n) => ({ ...m, sweepAt: Math.min(n, READ_MAX) * READ_STEP }));

/** What the rules had made of the same phrase, for the change of colour when the AI's answer arrives. */
export const ruled = (before: ReviewItem[] | undefined, item: ReviewItem): Label | null | undefined =>
  before && (before.find((b) => b.span && b.label !== "missing" && b.span.start < item.span!.end && b.span.end > item.span!.start)?.label ?? null);

interface Props {
  title: string;
  text: string;
  items: ReviewItem[];
  origin: "request" | "reply";
  vague: VagueTerm[];
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  /** Without it the highlights only show: the review is not there yet. */
  onSelectItem?: (id: string) => void;
  /** The rules' points, when this is the first look at the AI's. */
  before?: ReviewItem[];
}

export function SourcePane({ title, text, items, origin, vague, activeId, setActiveId, onSelectItem, before }: Props) {
  const marks = useMemo<Mark[]>(() => {
    const found = items
      .filter((i) => i.span && i.label !== "missing" && (i.origin ?? "request") === origin)
      .map((i) => ({ start: i.span!.start, end: i.span!.end, itemId: i.id, label: i.label, text: i.text, quote: i.quote ?? "", was: ruled(before, i) }));
    return onSelectItem ? found : reading(found);
  }, [items, origin, before, onSelectItem]);
  const lines = useMemo(() => buildLines(text, marks, vague, activeId), [text, marks, vague, activeId]);

  return (
    <SourceBox title={title} activeId={activeId}>
      <ol className="font-serif text-16 leading-7">
        {lines.map((pieces, n) => (
          <li key={n} className="grid grid-cols-[2.5rem_1fr] pr-4">
            <span aria-hidden className="select-none pr-3 text-right font-mono text-12 leading-7 text-muted">
              {n + 1}
            </span>
            <span className="min-w-0 whitespace-pre-wrap break-words">
              {pieces.length === 0 ? "\u00a0" : pieces.map((p, k) => <PieceView key={k} piece={p} activeId={activeId} setActiveId={setActiveId} onSelectItem={onSelectItem} />)}
            </span>
          </li>
        ))}
      </ol>
    </SourceBox>
  );
}

/** A titled, scrolling box that keeps the active phrase in view without moving the page. */
export function SourceBox({ title, activeId, children }: { title: string; activeId: string | null; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Keep the active phrase visible inside this pane (without scrolling the page).
  useEffect(() => {
    if (!activeId || !ref.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const el = ref.current.querySelector<HTMLElement>(`[data-item="${CSS.escape(activeId)}"]`);
    if (!el) return;
    const box = ref.current;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop + 24 || top > box.scrollTop + box.clientHeight - 48) {
      box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3), behavior: scrollBehavior() });
    }
    // From a point to its phrase: one soft ring. Waits a moment, so running over a list does not flicker.
    if (!el.matches(":hover, :focus")) timer = setTimeout(() => box.querySelectorAll<HTMLElement>(`[data-item="${CSS.escape(activeId)}"]`).forEach(pulse), 140);
    return () => clearTimeout(timer);
  }, [activeId]);

  return (
    // A long text gives way to what stands below it, down to 10rem. A short one keeps its own height:
    // with a height of 10rem and an automatic minimum, a flex item never shrinks below the smaller of the two.
    <section aria-label={title} data-source className="flex h-40 shrink basis-[max-content] flex-col">
      <h2 className="mb-2 text-13 font-medium text-muted">{title}</h2>
      {/* Focusable, so the keyboard can scroll it. */}
      <div ref={ref} tabIndex={0} role="group" aria-label={`${title}: text`} data-pulse-box className="relative min-h-0 overflow-auto rounded-card border border-line bg-surface py-3">
        {children}
      </div>
    </section>
  );
}

export function PieceView({
  piece,
  activeId,
  setActiveId,
  onSelectItem,
}: {
  piece: Piece;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  onSelectItem?: (id: string) => void;
}) {
  const inner = piece.vague ? (
    <span className="vague" title={piece.vague.why}>
      {piece.text}
    </span>
  ) : (
    piece.text
  );
  if (!piece.mark) return <>{inner}</>;
  const m = piece.mark;
  const change = m.was !== undefined && m.was !== m.label;
  const look = `mark mark-${m.label} ${m.sweepAt === undefined ? "" : "sweep"} ${change ? "recolour" : ""}`;
  const style = { "--d": `${m.sweepAt ?? 0}ms`, "--sweep": "200ms", "--was": m.was ? `var(--${m.was}-mark)` : "transparent" } as CSSProperties;
  if (!onSelectItem)
    return (
      <mark className={look} style={style}>
        {inner}
      </mark>
    );
  return (
    <mark
      data-item={m.itemId}
      data-active={activeId === m.itemId}
      className={look}
      style={style}
      role="button"
      tabIndex={0}
      aria-label={`“${m.quote}”: ${m.says ?? LABEL_NAMES[m.label]}, ${m.text}. Show it.`}
      title={`${m.says ?? LABEL_NAMES[m.label]}: ${m.text}`}
      onMouseEnter={() => setActiveId(m.itemId)}
      onMouseLeave={() => setActiveId(null)}
      onFocus={() => setActiveId(m.itemId)}
      onBlur={() => setActiveId(null)}
      onClick={() => onSelectItem(m.itemId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelectItem(m.itemId);
        }
      }}
    >
      {inner}
    </mark>
  );
}
