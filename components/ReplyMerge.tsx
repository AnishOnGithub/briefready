"use client";

import { CornerDownRight, GitMerge } from "lucide-react";
import type { ReplyDiff } from "@/lib/use-briefready";
import { MAX_CHARS } from "./RequestInput";

interface Props {
  reply: string;
  setReply: (v: string) => void;
  onMerge: () => void;
  busy: boolean;
  diff: ReplyDiff | null;
  merged: boolean;
}

export function ReplyMerge({ reply, setReply, onMerge, busy, diff, merged }: Props) {
  return (
    <section aria-labelledby="reply-title" className="no-print rounded-sm border border-dashed border-rule-strong p-5">
      <h2 id="reply-title" className="flex items-center gap-2 font-serif text-lg">
        <GitMerge size={17} aria-hidden /> {merged ? "Client replied again?" : "Client replied?"}
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        Paste their answer. Points it settles move to Confirmed, quoted from the reply and marked “from client reply”.
      </p>

      {diff && (
        <div role="status" className="rise mt-3 border-l-2 border-confirmed bg-paper-2 px-3 py-2 text-sm">
          <p className="font-medium text-confirmed">
            {diff.resolved.length} resolved by the reply · {diff.stillOpen} still open
          </p>
          {diff.resolved.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-ink-2">
              {diff.resolved.slice(0, 8).map((t, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <CornerDownRight size={13} className="mt-1 shrink-0 text-ink-3" aria-hidden /> {t}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <label htmlFor="reply" className="sr-only">
        Client reply
      </label>
      <textarea
        id="reply"
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        rows={5}
        placeholder="e.g. “We need 5 pages: home, menu, about, order and contact. Launch by 14 February. Budget up to £2,500.”"
        className="mt-3 w-full resize-y rounded-sm border border-rule bg-paper-2 px-3 py-2 font-serif text-[1rem] placeholder:text-ink-3 focus:border-ink focus:outline-none"
      />
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={onMerge}
          disabled={busy || !reply.trim() || reply.length > MAX_CHARS}
          className="rounded-sm bg-ink px-4 py-2 text-sm font-medium text-paper disabled:opacity-40"
        >
          Merge reply and re-check
        </button>
        <span className="font-mono text-xs text-ink-3">
          {reply.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
        </span>
      </div>
    </section>
  );
}
