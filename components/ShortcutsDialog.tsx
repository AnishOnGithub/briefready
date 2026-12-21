"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

const SHORTCUTS: [string, string][] = [
  ["Ctrl / ⌘ + Enter", "Analyse the request"],
  ["Ctrl / ⌘ + Shift + C", "Copy the draft brief"],
  ["?", "Show this list"],
  ["Tab / Shift + Tab", "Move between points and highlights"],
  ["Enter on a highlight", "Jump to its point in the review"],
  ["Esc", "Close dialogs, cancel an edit"],
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="shortcuts-title"
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-sm border border-rule-strong bg-paper p-0 text-ink backdrop:bg-black/40"
    >
      <div className="flex items-center justify-between border-b border-rule px-5 py-3">
        <h2 id="shortcuts-title" className="font-serif text-xl">
          Keyboard shortcuts
        </h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-ink-2 hover:text-ink">
          <X size={18} aria-hidden />
        </button>
      </div>
      <dl className="divide-y divide-rule px-5 py-2">
        {SHORTCUTS.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-2.5 text-sm">
            <dt className="text-ink-2">{v}</dt>
            <dd>
              <kbd className="rounded-sm border border-rule-strong bg-paper-2 px-2 py-0.5 font-mono text-xs">{k}</kbd>
            </dd>
          </div>
        ))}
      </dl>
    </dialog>
  );
}
