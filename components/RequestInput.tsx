"use client";

import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAX_REQUEST_CHARS as MAX_CHARS } from "@/lib/schemas";
import { PLACEHOLDER, THREAD_PLACEHOLDER } from "@/lib/samples";
import { MAX_THREAD_CHARS, threadProblem, type ParsedMessage } from "@/lib/thread";
import type { InputMode } from "@/lib/use-briefready";
import type { VagueTerm } from "@/lib/types";
import { FileButton, type FileNote } from "./FileButton";
import { ThreadInput } from "./ThreadInput";
import { Kbd, ProChip } from "./ui/bits";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/field";
import { Segmented } from "./ui/segmented";

export { MAX_CHARS };

interface Props {
  mode: InputMode;
  setMode: (m: InputMode) => void;
  value: string;
  onChange: (v: string) => void;
  threadRaw: string;
  setThreadRaw: (v: string) => void;
  messages: ParsedMessage[];
  setMessages: (m: ParsedMessage[]) => void;
  onAnalyse: () => void;
  redact: boolean;
  onRedactChange: (v: boolean) => void;
  vague: VagueTerm[];
}

/** One box: the text on top, everything you can do with it along the bottom edge. */
export function RequestInput(p: Props) {
  const thread = p.mode === "conversation";
  const value = thread ? p.threadRaw : p.value;
  const len = thread ? p.messages.reduce((n, m) => n + m.text.length, 0) : value.length;
  const max = thread ? MAX_THREAD_CHARS : MAX_CHARS;
  const problem = thread ? threadProblem(p.messages) : undefined;
  const over = len > max;
  const wrong = over || Boolean(problem);
  const [note, setNote] = useState<FileNote>(null);
  // Reading takes a moment: the text goes behind whatever stands in the box by then, and replaces nothing.
  const now = useRef(value);
  useEffect(() => {
    now.current = value;
  });
  const type = thread ? p.setThreadRaw : p.onChange;
  const addText = (text: string) => type(now.current.trim() ? `${now.current.trimEnd()}\n\n${text}` : text);
  const words = [...new Set(p.vague.map((v) => `“${v.term}”`))];

  return (
    <div className="space-y-3">
      <div
        className={`rounded-card border bg-surface transition-colors focus-within:outline-1 ${wrong ? "border-missing outline-missing" : "border-field focus-within:border-accent focus-within:outline-accent"}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3">
          <Segmented
            label="What are you pasting?"
            value={p.mode}
            onChange={p.setMode}
            options={[
              { value: "single", label: "Single message" },
              {
                value: "conversation",
                label: (
                  <>
                    Conversation <ProChip />
                  </>
                ),
              },
            ]}
          />
          <FileButton key={p.mode} onText={addText} onNote={setNote} />
        </div>
        <label htmlFor="request" className="sr-only">
          {thread ? "Conversation with the client" : "Client project request"}
        </label>
        <textarea
          id="request"
          key={p.mode}
          value={value}
          onChange={(e) => {
            setNote(null);
            type(e.target.value);
          }}
          placeholder={thread ? THREAD_PLACEHOLDER : PLACEHOLDER}
          aria-describedby="privacy-note char-count"
          aria-invalid={wrong}
          spellCheck={false}
          className="block min-h-52 w-full lg:min-h-48 resize-y bg-transparent p-4 font-serif text-16 outline-none placeholder:font-sans"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line p-3">
          <label className="flex cursor-pointer items-center gap-2 text-13">
            <Checkbox checked={p.redact} onChange={(e) => p.onRedactChange(e.target.checked)} />
            Mask emails &amp; phone numbers
          </label>
          <span id="char-count" className={`font-mono text-12 sm:ml-auto ${over ? "font-medium text-missing" : "text-muted"}`} aria-live={over ? "polite" : "off"}>
            {len.toLocaleString("en")} / {max.toLocaleString("en")}
            {over ? " · too long" : ""}
          </span>
          <Button variant="primary" onClick={p.onAnalyse} disabled={value.trim() === "" || wrong || (thread && p.messages.length === 0)} className="w-full sm:w-auto" aria-keyshortcuts="Control+Enter Meta+Enter">
            {thread ? "Analyse conversation" : "Analyse request"} <ArrowRight size={16} aria-hidden />
          </Button>
        </div>
      </div>
      <div role="status">{note && <p className={`text-13 ${note.bad ? "text-missing" : "text-muted"}`}>{note.text}</p>}</div>
      {!thread && over && (
        <p role="alert" className="text-13 text-missing">
          This is {(len - max).toLocaleString("en")} characters over the limit. Remove the parts that are not about the project.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-13 text-missing">
          {problem}
        </p>
      )}
      {thread && p.messages.length > 0 && <ThreadInput messages={p.messages} setMessages={p.setMessages} />}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-13 text-muted">
        <p className="md:min-h-5">
          {!thread && words.length > 0 && (
            <>
              Vague so far: {words.slice(0, 6).join(", ")}
              {words.length > 6 ? ` and ${words.length - 6} more` : ""}
            </>
          )}
        </p>
        <p className="hidden items-center gap-1 md:flex">
          <Kbd>Ctrl / ⌘</Kbd>
          <Kbd>Enter</Kbd>
          <span className="ml-1">to analyse</span>
        </p>
      </div>
    </div>
  );
}
