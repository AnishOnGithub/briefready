"use client";

import { Check, LoaderCircle } from "lucide-react";
import { threadSource } from "@/lib/thread";
import { STEPS, type Preview } from "@/lib/use-briefready";
import { SourcePane } from "./SourcePane";
import { ThreadPane } from "./ThreadPane";
import { Card, Skeleton } from "./ui/bits";
import { Button } from "./ui/button";

interface Props {
  step: number;
  onCancel: () => void;
  purpose: "analyse" | "merge" | "again";
  preview: Preview | null;
  /** Room above, so the text is where the review will have it. */
  className?: string;
}

const nothing = () => {};

/** The real steps of the analysis, next to the text and what the rules have already found in it. */
export function AnalysisProgress({ step, onCancel, purpose, preview, className = "" }: Props) {
  const pane = { activeId: null, setActiveId: nothing, items: preview?.items ?? [] };
  const found = !preview?.quick && pane.items.some((i) => i.span && i.label !== "missing");
  const title = preview?.messages ? "Conversation" : "Original request";
  return (
    <section aria-label="Analysis progress" className={`grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,8fr)_minmax(0,6fr)] ${className}`}>
      <div className="flex max-h-[calc(100dvh-10rem)] flex-col gap-3 max-md:order-2">
        {preview?.messages ? (
          <ThreadPane title={title} messages={preview.messages} ranges={threadSource(preview.messages).ranges} {...pane} />
        ) : (
          preview && <SourcePane title={title} text={preview.text} origin="request" vague={[]} {...pane} />
        )}
        {found && <p className="text-13 text-muted">Rules found these first. The AI is still reading.</p>}
      </div>
      <div className="space-y-5">
        <Card className="p-5">
          <h1 className="text-16 font-semibold">{purpose === "merge" ? "Merging the client’s reply" : "Reading the request"}</h1>
          <ol className="mt-4 space-y-2.5" aria-live="polite">
            {STEPS.map((label, i) => {
              const done = i < step;
              const current = i === step;
              return (
                <li key={label} className={`flex items-center gap-2.5 ${current ? "font-medium" : "text-muted"}`} aria-current={current ? "step" : undefined}>
                  <span className="flex size-4 items-center justify-center" aria-hidden>
                    {done ? <Check size={16} className="draw text-confirmed" /> : current ? <LoaderCircle size={16} className="animate-spin text-accent" /> : <span className="size-1.5 rounded-full bg-field" />}
                  </span>
                  {label}
                  <span className="sr-only">{done ? "(done)" : current ? "(in progress)" : "(waiting)"}</span>
                </li>
              );
            })}
          </ol>
          <Button size="sm" onClick={onCancel} className="mt-5">
            Cancel
          </Button>
        </Card>
        <Card className="hidden divide-y divide-line sm:block">
          {["w-3/5", "w-2/5", "w-1/2", "w-2/3"].map((w) => (
            <div key={w} className="space-y-2.5 p-4">
              <Skeleton className={`h-4 ${w}`} />
              <Skeleton className="h-3 w-4/5" />
            </div>
          ))}
        </Card>
      </div>
      <Card className="hidden space-y-4 p-5 xl:block">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-3 w-3/5" />
        <Skeleton className="mt-8 h-4 w-32" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-2/3" />
      </Card>
    </section>
  );
}
