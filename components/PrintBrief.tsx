"use client";

import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import type { DraftBrief } from "@/lib/brief";
import { briefFor, letterhead, useDetails } from "@/lib/details";
import { BriefView } from "./BriefView";

/**
 * The brief on paper. It stands beside the app, not in it, so that print can leave the whole app out
 * and page breaks work. The outer boxes are a table only so that the footer repeats on every page.
 */
export function PrintBrief({ brief, clientName }: { brief: DraftBrief; clientName: string }) {
  const [today, setToday] = useState(() => new Date());
  // A tab left open overnight still prints the right date.
  useEffect(() => {
    const now = () => flushSync(() => setToday(new Date()));
    window.addEventListener("beforeprint", now);
    return () => window.removeEventListener("beforeprint", now);
  }, []);
  const h = letterhead(useDetails(), clientName, today);

  return createPortal(
    <div id="print-brief">
      <div className="print-body">
        <div>
          {h && (
            <header className="mb-6 flex items-start justify-between gap-6 border-b border-line pb-4">
              <div className="flex min-w-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {h.logo && <img src={h.logo} alt={h.title ? "" : "Logo"} className="h-12 max-w-40 object-contain" />}
                <div>
                  {h.title && <p className="text-16 font-semibold">{h.title}</p>}
                  {h.subtitle && <p className="text-13 text-muted">{h.subtitle}</p>}
                </div>
              </div>
              <div className="shrink-0 text-right text-13">
                {h.client && <p>Prepared for {h.client}</p>}
                <p className="text-muted">{h.date}</p>
              </div>
            </header>
          )}
          <BriefView brief={h?.title ? briefFor(brief, h.title) : brief} />
        </div>
      </div>
      {h?.footer && (
        <footer className="print-foot">
          <div>
            <p className="mt-4 border-t border-line pt-2 text-12 text-muted">{h.footer}</p>
          </div>
        </footer>
      )}
    </div>,
    document.body,
  );
}
