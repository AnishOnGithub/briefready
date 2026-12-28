"use client";

import { useMemo } from "react";
import type { Message, MessageRange, ReviewItem, ScopeAlert, VagueTerm } from "@/lib/types";
import { messageNumber } from "@/lib/thread";
import { useFirst } from "@/lib/motion";
import { buildLines, PieceView, reading, ruled, SourceBox, type Mark } from "./SourcePane";

interface Props {
  title: string;
  messages: Message[];
  /** Where each client message sits in the analysed text, for the review's highlights. */
  ranges?: MessageRange[];
  items?: ReviewItem[];
  vague?: VagueTerm[];
  /** For messages after the agreement: highlight what they change. */
  alerts?: ScopeAlert[];
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  onSelect?: (id: string) => void;
  /** The rules' points, when this is the first look at the AI's. */
  before?: ReviewItem[];
  /** Messages that were just checked: their highlights are drawn. */
  fresh?: string[];
}
const NONE: string[] = [];

const ALERT_LABEL = { open: "unclear", accepted: "confirmed" } as const;

/** A conversation, oldest first. The client's words carry highlights; the user's own messages are context. */
export function ThreadPane({ title, messages, ranges = [], items = [], vague = [], alerts = [], activeId, setActiveId, onSelect, before, fresh = NONE }: Props) {
  const first = useFirst(fresh.length > 0 ? fresh : null, title);
  const views = useMemo(
    () => {
      let drawn = 0;
      return messages.map((m) => {
        const r = ranges.find((x) => x.id === m.id);
        const marks: Mark[] = r
          ? items
              .filter((i) => i.span && i.label !== "missing" && (i.origin ?? "request") === "request" && i.span.start >= r.start && i.span.end <= r.end)
              .map((i) => ({ start: i.span!.start - r.start, end: i.span!.end - r.start, itemId: i.id, label: i.label, text: i.text, quote: i.quote ?? "", was: ruled(before, i) }))
          : alerts.flatMap((a) =>
              a.messageId === m.id && a.status !== "dismissed" ? [{ start: a.span.start, end: a.span.end, itemId: a.id, label: ALERT_LABEL[a.status], text: a.effect, quote: a.quote, says: "Scope alert" }] : [],
            );
        const words = r ? vague.filter((v) => v.span.start >= r.start && v.span.end <= r.end).map((v) => ({ ...v, span: { start: v.span.start - r.start, end: v.span.end - r.start } })) : [];
        const shown = !onSelect || (first && fresh.includes(m.id)) ? reading(marks).map((x) => ({ ...x, sweepAt: Math.min(drawn++, 12) * 200 })) : marks;
        return { m, lines: buildLines(m.text, shown, words, activeId) };
      });
    },
    [messages, ranges, items, vague, alerts, activeId, onSelect, before, fresh, first],
  );

  return (
    <SourceBox title={title} activeId={activeId}>
      <ol className="divide-y divide-line">
        {views.map(({ m, lines }) => (
          <li key={m.id} className={`grid grid-cols-[2.5rem_1fr] py-2.5 pr-4 first:pt-0 last:pb-0 ${m.author === "me" ? "text-muted" : ""}`}>
            <span aria-hidden className="select-none pr-3 text-right font-mono text-12 leading-5 text-muted">
              {messageNumber(m.id)}
            </span>
            <div className="min-w-0">
              <p className="text-12 leading-5 text-muted">
                <span className="sr-only">Message {messageNumber(m.id)}, </span>
                <span className="font-medium">{m.author === "me" ? "You" : "Client"}</span>
                {m.timestamp ? ` · ${m.timestamp}` : ""}
              </p>
              <div className="whitespace-pre-wrap break-words font-serif text-16 leading-6">
                {lines.map((pieces, n) => (
                  <div key={n}>{pieces.length === 0 ? "\u00a0" : pieces.map((p, k) => <PieceView key={k} piece={p} activeId={activeId} setActiveId={setActiveId} onSelectItem={onSelect} />)}</div>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </SourceBox>
  );
}
