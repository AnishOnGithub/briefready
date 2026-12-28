"use client";

import { setReduceMotion, useReducedMotion } from "@/lib/motion";
import { Kbd } from "./ui/bits";
import { Dialog } from "./ui/dialog";
import { Switch } from "./ui/field";

const SHORTCUTS: [string[], string][] = [
  [["Ctrl / ⌘", "Enter"], "Analyse the request"],
  [["Ctrl / ⌘", "Shift", "C"], "Copy the draft brief"],
  [["Tab"], "Move between points and highlights"],
  [["Enter"], "On a highlight: jump to its point"],
  [["Esc"], "Close dialogs, cancel an edit"],
  [["?"], "Show this list"],
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { reduced, byDevice } = useReducedMotion();
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts">
      <dl className="divide-y divide-line">
        {SHORTCUTS.map(([keys, what]) => (
          <div key={what} className="flex items-center justify-between gap-4 py-2.5">
            <dt>{what}</dt>
            <dd className="flex shrink-0 items-center gap-1">
              {keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <label className="mt-2 flex items-center justify-between gap-4 border-t border-line pt-4">
        <span>
          <span className="block font-medium">Reduce motion</span>
          <span className="block text-13 text-muted">{byDevice ? "On, because your device asks for it." : "Show every change at once, without animation."}</span>
        </span>
        <Switch checked={reduced} disabled={byDevice} onCheckedChange={setReduceMotion} aria-label="Reduce motion" />
      </label>
    </Dialog>
  );
}
