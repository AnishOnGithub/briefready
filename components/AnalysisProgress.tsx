"use client";

import { Check, LoaderCircle } from "lucide-react";
import { STEPS } from "@/lib/use-briefready";
import { Card, Skeleton } from "./ui/bits";
import { Button } from "./ui/button";

/** The real steps of the analysis, over the shape of the review that is coming. */
export function AnalysisProgress({ step, onCancel, purpose }: { step: number; onCancel: () => void; purpose: "analyse" | "merge" | "again" }) {
  return (
    <section aria-label="Analysis progress" className="fade grid items-start gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
      <Card className="p-5">
        <h1 className="text-16 font-semibold">{purpose === "merge" ? "Merging the client’s reply" : "Reading the request"}</h1>
        <ol className="mt-4 space-y-2.5" aria-live="polite">
          {STEPS.map((label, i) => {
            const done = i < step;
            const current = i === step;
            return (
              <li key={label} className={`flex items-center gap-2.5 ${current ? "font-medium" : "text-muted"}`} aria-current={current ? "step" : undefined}>
                <span className="flex size-4 items-center justify-center" aria-hidden>
                  {done ? <Check size={16} className="text-confirmed" /> : current ? <LoaderCircle size={16} className="animate-spin text-accent" /> : <span className="size-1.5 rounded-full bg-field" />}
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
      <div className="hidden space-y-6 sm:block">
        <Card className="space-y-4 p-5">
          <div className="flex justify-between">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-6 w-14" />
          </div>
          <Skeleton className="h-2 w-full" />
          <div className="grid grid-cols-3 gap-6">
            <Skeleton className="h-4" />
            <Skeleton className="h-4" />
            <Skeleton className="h-4" />
          </div>
        </Card>
        <Card className="divide-y divide-line">
          {["w-3/5", "w-2/5", "w-1/2", "w-2/3"].map((w) => (
            <div key={w} className="space-y-2.5 p-4">
              <Skeleton className={`h-4 ${w}`} />
              <Skeleton className="h-3 w-4/5" />
            </div>
          ))}
        </Card>
      </div>
    </section>
  );
}
