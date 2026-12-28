"use client";

import { CornerDownRight } from "lucide-react";
import { MAX_REQUEST_CHARS } from "@/lib/schemas";
import type { ReplyDiff } from "@/lib/use-briefready";
import { ProChip } from "./ui/bits";
import { Button } from "./ui/button";
import { Textarea } from "./ui/field";

interface Props {
  reply: string;
  setReply: (v: string) => void;
  /** Before an agreement: merge the answer into the review. */
  onMerge: () => void;
  /** After it: compare the message with the agreed brief. */
  onCheck: () => void;
  agreedVersion?: number;
  diff: ReplyDiff | null;
  again: boolean;
  /** Outlined by the guided demo. */
  spotlight?: boolean;
}

/** One box for whatever the client writes next. What it does depends on whether the brief is agreed. */
export function ReplyBox({ reply, setReply, onMerge, onCheck, agreedVersion, diff, again, spotlight }: Props) {
  const over = reply.length > MAX_REQUEST_CHARS;
  return (
    <section id="reply-box" aria-labelledby="reply-title" className={`no-print shrink-0 rounded-card border bg-surface p-4 ${spotlight ? "border-accent outline-1 -outline-offset-1 outline-accent" : "border-line"}`}>
      <h2 id="reply-title" className="flex items-center gap-2 text-14 font-semibold">
        {agreedVersion ? "New client message?" : again ? "Client replied again?" : "Client replied?"}
        {agreedVersion !== undefined && <ProChip />}
      </h2>
      <p className="mt-0.5 text-13 text-muted">
        {agreedVersion ? `See what it changes about version ${agreedVersion}. Checked by rules in your browser.` : "Paste the answer. Points it settles become Confirmed, quoted from the reply."}
      </p>

      {diff && !agreedVersion && (
        <div role="status" className="rise mt-3 rounded-control bg-confirmed-tint px-3 py-2 text-13">
          <p className="font-medium text-confirmed">
            {diff.resolved.length} resolved by the reply · {diff.stillOpen} still open
          </p>
          {diff.resolved.length > 0 && (
            <ul className="mt-1 max-h-24 space-y-0.5 overflow-y-auto">
              {diff.resolved.map((t, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <CornerDownRight size={13} className="mt-1 shrink-0 text-muted" aria-hidden /> {t}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <label htmlFor="reply" className="sr-only">
        {agreedVersion ? "New client message" : "Client reply"}
      </label>
      <Textarea
        id="reply"
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        rows={3}
        aria-invalid={over}
        placeholder={agreedVersion ? "e.g. “Could we also add a blog? And we now need it by 1 March.”" : "e.g. “Five pages, live by 14 February. Budget up to £2,500.”"}
        className="mt-3 min-h-20 font-serif text-16 placeholder:font-sans placeholder:text-14"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button variant={agreedVersion ? "primary" : "secondary"} size="sm" onClick={agreedVersion ? onCheck : onMerge} disabled={!reply.trim() || over}>
          {agreedVersion ? "Check for scope changes" : "Merge reply"}
        </Button>
        {reply.length > MAX_REQUEST_CHARS * 0.8 && (
          <span className={`font-mono text-12 ${over ? "font-medium text-missing" : "text-muted"}`}>
            {reply.length.toLocaleString("en")} / {MAX_REQUEST_CHARS.toLocaleString("en")}
          </span>
        )}
      </div>
    </section>
  );
}
