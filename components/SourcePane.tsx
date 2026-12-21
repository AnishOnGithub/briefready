"use client";

import { useEffect, useMemo, useRef } from "react";
import { LABEL_NAMES } from "@/lib/categories";
import type { Label, ReviewItem, VagueTerm } from "@/lib/types";

interface Mark {
  start: number;
  end: number;
  itemId: string;
  label: Label;
  text: string;
  quote: string;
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

interface Props {
  title: string;
  text: string;
  items: ReviewItem[];
  origin: "request" | "reply";
  vague: VagueTerm[];
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  onSelectItem: (id: string) => void;
}

export function SourcePane({ title, text, items, origin, vague, activeId, setActiveId, onSelectItem }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  const marks = useMemo<Mark[]>(
    () =>
      items
        .filter((i) => i.span && i.label !== "missing" && (i.origin ?? "request") === origin)
        .map((i) => ({ start: i.span!.start, end: i.span!.end, itemId: i.id, label: i.label, text: i.text, quote: i.quote ?? "" })),
    [items, origin],
  );
  const lines = useMemo(() => buildLines(text, marks, vague, activeId), [text, marks, vague, activeId]);

  // Keep the active phrase visible inside this pane (without scrolling the page).
  useEffect(() => {
    if (!activeId || !ref.current) return;
    const el = ref.current.querySelector<HTMLElement>(`[data-item="${CSS.escape(activeId)}"]`);
    if (!el) return;
    const box = ref.current;
    const top = el.offsetTop - box.offsetTop;
    if (top < box.scrollTop + 24 || top > box.scrollTop + box.clientHeight - 48) {
      box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3), behavior: "smooth" });
    }
  }, [activeId]);

  return (
    <section aria-label={title} className="flex min-h-0 flex-col">
      <h2 className="mb-2 font-mono text-xs uppercase tracking-[0.14em] text-ink-3">{title}</h2>
      <div ref={ref} className="relative min-h-0 overflow-auto rounded-sm border border-rule bg-paper-2 py-3">
        <ol className="font-serif text-[1.02rem] leading-[1.9]">
          {lines.map((pieces, n) => (
            <li key={n} className="grid grid-cols-[2.75rem_1fr] pr-4">
              <span aria-hidden className="select-none pr-3 text-right font-mono text-[0.7rem] leading-[2.7] text-ink-3">
                {n + 1}
              </span>
              <span className="min-w-0 whitespace-pre-wrap break-words">
                {pieces.length === 0 ? "\u00a0" : pieces.map((p, k) => <PieceView key={k} piece={p} activeId={activeId} setActiveId={setActiveId} onSelectItem={onSelectItem} />)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function PieceView({
  piece,
  activeId,
  setActiveId,
  onSelectItem,
}: {
  piece: Piece;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  onSelectItem: (id: string) => void;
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
  return (
    <mark
      data-item={m.itemId}
      data-active={activeId === m.itemId}
      className={`mark mark-${m.label} text-inherit`}
      style={{ color: "inherit" }}
      role="button"
      tabIndex={0}
      aria-label={`“${m.quote}”: ${LABEL_NAMES[m.label]}, ${m.text}. Show this point in the review.`}
      title={`${LABEL_NAMES[m.label]}: ${m.text}`}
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
