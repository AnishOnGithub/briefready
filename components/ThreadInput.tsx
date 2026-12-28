"use client";

import { ArrowUpToLine, Scissors } from "lucide-react";
import { canSplit, MAX_MESSAGES, mergeUp, messageNumber, setAuthor, splitMessage, type ParsedMessage } from "@/lib/thread";
import { IconButton } from "./ui/button";
import { Select } from "./ui/field";
import { Segmented } from "./ui/segmented";

interface Props {
  messages: ParsedMessage[];
  setMessages: (m: ParsedMessage[]) => void;
}

/** How the pasted conversation was split, for the user to correct before it is analysed. */
export function ThreadInput({ messages, setMessages }: Props) {
  const names = [...new Set(messages.map((m) => m.name).filter((n): n is string => Boolean(n)))];
  const mine = names.find((n) => messages.every((m) => (m.name === n) === (m.author === "me")));
  const one = messages.length === 1;

  return (
    <section aria-label="Messages found" className="rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
        <p className="text-13">
          <span className="font-medium">{one ? "1 message found" : `${messages.length} messages found`}</span>
          <span className="text-muted">{one ? ". If there are more, split it below." : ". Check who wrote what."}</span>
        </p>
        {names.length > 1 && (
          <label className="flex items-center gap-2 text-13 text-muted">
            Which one are you?
            <Select value={mine ?? ""} onChange={(e) => setMessages(messages.map((m) => ({ ...m, author: m.name === e.target.value ? "me" : "client" })))} className="max-w-48">
              {!mine && <option value="">Set by hand</option>}
              {names.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </Select>
          </label>
        )}
      </div>
      <ol className="max-h-96 divide-y divide-line overflow-y-auto" tabIndex={0} aria-label="Messages">
        {messages.slice(0, MAX_MESSAGES * 2).map((m, i) => {
          const n = messageNumber(m.id);
          return (
            <li key={m.id} className={`grid grid-cols-[1.5rem_1fr] gap-x-2 px-4 py-3 ${m.author === "me" ? "bg-canvas" : ""}`}>
              <span className="pt-1 font-mono text-12 text-muted" aria-hidden>
                {n}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Segmented
                    label={`Who wrote message ${n}`}
                    value={m.author}
                    onChange={(a) => setMessages(setAuthor(messages, m.id, a))}
                    options={[
                      { value: "client", label: "Client" },
                      { value: "me", label: "Me" },
                    ]}
                  />
                  <span className="min-w-0 truncate text-12 text-muted max-sm:order-last max-sm:w-full">{[m.name, m.timestamp].filter(Boolean).join(" · ")}</span>
                  <span className="ml-auto flex">
                    {canSplit(m) && (
                      <IconButton small label={`Split message ${n}`} hint="Split in two" onClick={() => setMessages(splitMessage(messages, m.id))}>
                        <Scissors size={14} aria-hidden />
                      </IconButton>
                    )}
                    {i > 0 && (
                      <IconButton small label={`Merge message ${n} into the one above`} hint="Merge into the one above" onClick={() => setMessages(mergeUp(messages, m.id))}>
                        <ArrowUpToLine size={14} aria-hidden />
                      </IconButton>
                    )}
                  </span>
                </div>
                <p className={`mt-1.5 max-w-prose whitespace-pre-wrap break-words font-serif text-16 ${m.author === "me" ? "text-muted" : ""}`}>{m.text}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="border-t border-line px-4 py-2 text-12 text-muted">Only the client’s messages count as evidence. Yours are read for context.</p>
    </section>
  );
}
