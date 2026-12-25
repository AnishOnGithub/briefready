"use client";

import { CornerDownRight, GitMerge } from "lucide-react";
import type { ReplyDiff } from "@/lib/use-briefready";
import { MAX_CHARS } from "./RequestInput";
import { Button } from "./ui/button";
import { Textarea } from "./ui/field";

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
    <section aria-labelledby="reply-title" className="no-print rounded-card border border-line bg-surface p-5">
      <h2 id="reply-title" className="flex items-center gap-2 text-16 font-semibold">
        <GitMerge size={16} aria-hidden /> {merged ? "Client replied again?" : "Client replied?"}
      </h2>
      <p className="mt-1 text-13 text-muted">
        Paste their answer. Points it settles move to Confirmed, quoted from the reply and marked “from client reply”.
      </p>

      {diff && (
        <div role="status" className="rise mt-3 rounded-control bg-confirmed-tint px-3 py-2.5 text-13">
          <p className="font-medium text-confirmed">
            {diff.resolved.length} resolved by the reply · {diff.stillOpen} still open
          </p>
          {diff.resolved.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {diff.resolved.slice(0, 8).map((t, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <CornerDownRight size={13} className="mt-1 shrink-0 text-muted" aria-hidden /> {t}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <label htmlFor="reply" className="sr-only">
        Client reply
      </label>
      <Textarea
        id="reply"
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        rows={5}
        placeholder="e.g. “We need 5 pages: home, menu, about, order and contact. Launch by 14 February. Budget up to £2,500.”"
        className="mt-3"
      />
      <div className="mt-2 flex items-center gap-3">
        <Button
          variant="primary"
          onClick={onMerge}
          disabled={busy || !reply.trim() || reply.length > MAX_CHARS}
        >
          Merge reply and re-check
        </Button>
        <span className="font-mono text-12 text-muted">
          {reply.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
        </span>
      </div>
    </section>
  );
}
