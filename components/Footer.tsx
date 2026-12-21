"use client";

import { useEffect, useState } from "react";

type Health = { ok: boolean; aiConfigured: boolean; model: string | null } | null;

export function Footer() {
  const [health, setHealth] = useState<Health>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/health", { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((h: Health) => setHealth(h))
      .catch((e: unknown) => {
        if ((e as Error).name !== "AbortError") setFailed(true);
      });
    return () => ctrl.abort();
  }, []);

  let dot = "bg-rule-strong";
  let text = "Checking service…";
  if (failed) {
    dot = "bg-missing";
    text = "Server unreachable";
  } else if (health?.ok && health.aiConfigured) {
    dot = "bg-confirmed";
    text = `AI ready · ${health.model}`;
  } else if (health?.ok) {
    dot = "bg-unclear";
    text = "Demo mode · no AI key configured";
  }

  return (
    <footer className="no-print mt-auto border-t border-rule">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3 text-xs text-ink-3 md:px-8">
        <span className="flex items-center gap-2" role="status" aria-live="polite">
          <span className={`inline-block h-2 w-2 rounded-full ${dot}`} aria-hidden />
          {text}
        </span>
        <span>Draft for review. BriefReady never sends anything to your client.</span>
      </div>
    </footer>
  );
}
