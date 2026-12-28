"use client";

import { CornerDownRight, RotateCcw } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import type { Example } from "@/lib/example";
import { LABEL_META } from "./LabelBadge";
import { Button } from "./ui/button";

/** Plays once per visit; coming back to the start screen shows the finished markup. */
let played = false;

const START = 400;
const STEP = 500; // 350 ms sweep, 150 ms apart
const after = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/**
 * A short request being marked up, beside the headline. Everything in it is what the rules returned
 * for this text (lib/example.ts). CSS plays it, so it needs no script to start and blocks nothing.
 */
export function HeroDemo({ example, onTry }: { example: Example; onTry: () => void }) {
  const [run, setRun] = useState(0);
  const [rest] = useState(() => played);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    played = true;
  }, []);

  const starts = example.lines.reduce<number[]>((all, l) => [...all, (all.at(-1) ?? 0) + l.marks.length], [0]);
  const end = START + starts.at(-1)! * STEP;
  const count = (label: string) => example.lines.flatMap((l) => l.marks).filter((m) => m.label === label).length;

  return (
    <aside
      aria-label="Example"
      className="rounded-card border border-line bg-surface p-4"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <p className="sr-only">
        A sample request, marked up: {count("confirmed")} phrases confirmed, {count("unclear")} unclear, and the question to send back.
      </p>
      <div className="mb-2 flex items-center gap-2 text-12 text-muted">
        <span className="font-medium">Example</span>
        <button
          type="button"
          onClick={() => {
            setRun(run + 1);
            setPaused(false); // the pointer is on the button: that is a press, not a wish to stop
          }}
          className="-my-1 inline-flex min-h-6 items-center gap-1 rounded-control px-1 hover:text-fg"
        >
          <RotateCcw size={11} aria-hidden /> Replay
        </button>
        <Button size="sm" onClick={onTry} className="-my-1 ml-auto">
          Try this example
        </Button>
      </div>

      <div key={run} aria-hidden data-rest={rest && run === 0} data-paused={paused} className="demo space-y-1.5">
        {example.lines.map((line, n) => (
          <div key={n} className="grid grid-cols-[minmax(0,1fr)_9.5rem] gap-x-3">
            <p className="font-serif text-16 leading-6">
              {cut(line).map(({ text, mark }, k) =>
                mark === undefined ? (
                  text
                ) : (
                  <mark key={k} className={`mark sweep mark-${line.marks[mark].label}`} style={after(START + (starts[n] + mark) * STEP)}>
                    {text}
                  </mark>
                ),
              )}
            </p>
            <ul className="border-l border-line pl-3">
              {line.marks.map((m, k) => {
                const { Icon, text } = LABEL_META[m.label];
                return (
                  <li key={k} className={`demo-in flex items-start gap-1.5 py-0.5 text-12 font-medium leading-4 ${text}`} style={after(START + (starts[n] + k) * STEP + 350)}>
                    <Icon size={12} strokeWidth={2.4} className="mt-0.5 shrink-0" />
                    {m.tag}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {example.missing.length > 0 && (
          <p className="demo-in pt-0.5 text-13 text-missing" style={after(end + 100)}>
            Missing: {example.missing.join(", ")}…
          </p>
        )}
        <p className="demo-in demo-slide flex items-start gap-1.5 border-t border-line pt-2 text-13 font-medium" style={after(end + 450)}>
          <CornerDownRight size={13} className="mt-1 shrink-0 text-accent" />
          {example.question}
        </p>
      </div>
    </aside>
  );
}

/** The sentence in pieces: plain text, and phrases by the index of their mark. */
function cut({ text, marks }: Example["lines"][number]): { text: string; mark?: number }[] {
  const out: { text: string; mark?: number }[] = [];
  let at = 0;
  marks.forEach((m, mark) => {
    if (m.start < at) return;
    if (m.start > at) out.push({ text: text.slice(at, m.start) });
    out.push({ text: text.slice(m.start, m.end), mark });
    at = m.end;
  });
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
