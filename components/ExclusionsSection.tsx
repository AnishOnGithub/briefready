"use client";

import { CircleMinus, X } from "lucide-react";
import { EXCLUSIONS_TITLE, exclusionText } from "@/lib/brief";
import type { Exclusion } from "@/lib/exclusions";
import { Badge } from "./ui/bits";
import { Button, IconButton } from "./ui/button";

export type Decide = (e: Exclusion, what: "in" | "out" | "dismissed" | "open") => void;

/** The last section of the brief. With `onDecide` each one can be settled; print shows plain text. */
export function ExclusionsSection({ exclusions, onDecide }: { exclusions: Exclusion[]; onDecide?: Decide }) {
  /** The button pressed goes away with its row, so the keyboard moves on to the list. */
  const decide = (e: Exclusion, what: "in" | "out" | "dismissed" | "open") => {
    onDecide?.(e, what);
    requestAnimationFrame(() => document.getElementById(what === "out" || what === "open" ? `exclusion-${e.id}` : "exclusions")?.focus({ preventScroll: true }));
  };
  return (
    <section aria-labelledby={onDecide && "exclusions"}>
      <h3 id={onDecide && "exclusions"} tabIndex={onDecide && -1} className="mb-2 border-b border-line pb-1 text-14 font-semibold">
        {EXCLUSIONS_TITLE}
      </h3>
      {onDecide && <p className="mb-2 text-12 text-muted">Things clients often assume are included. Suggestions, except where the client’s words are quoted.</p>}
      <ul className={onDecide ? "divide-y divide-line text-13" : "space-y-1.5 text-13"}>
        {exclusions.map((e) =>
          onDecide ? (
            <li key={e.id} id={`exclusion-${e.id}`} tabIndex={-1} className="py-2.5 first:pt-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p>
                    {e.text} {e.by === "ai" && <Badge className="align-middle">AI suggestion</Badge>}
                  </p>
                  {e.by === "client" && <p className="mt-0.5 font-serif text-13 italic text-muted">“{e.reason}”</p>}
                  {e.status === "open" && <p className="mt-0.5 text-12 text-muted">{e.reason}</p>}
                </div>
                {e.status === "out" ? (
                  <span className="flex shrink-0 items-center gap-1">
                    <span className="rise flex items-center gap-1 whitespace-nowrap font-medium">
                      <CircleMinus size={14} aria-hidden /> Not included
                    </span>
                    {/* The client said so. To change it, change the point itself. */}
                    {e.by !== "client" && <Button size="sm" variant="ghost" aria-label={`Undo: not included: ${e.text}`} onClick={() => decide(e, "open")}>
                      Undo
                    </Button>}
                  </span>
                ) : (
                  <IconButton small label={`Dismiss: ${e.text}`} hint="Take it off the list" onClick={() => decide(e, "dismissed")}>
                    <X size={14} aria-hidden />
                  </IconButton>
                )}
              </div>
              {e.status === "open" && (
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <Button size="sm" aria-label={`Mark as not included: ${e.text}`} onClick={() => decide(e, "out")}>
                    Not included
                  </Button>
                  <Button size="sm" aria-label={`Mark as included: ${e.text}`} onClick={() => decide(e, "in")}>
                    Included
                  </Button>
                </div>
              )}
            </li>
          ) : (
            <li key={e.id}>{exclusionText(e)}</li>
          ),
        )}
      </ul>
    </section>
  );
}
