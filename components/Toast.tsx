"use client";

import { Check } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface ToastState {
  id: number;
  msg: string;
  /** Takes back what the message is about. Offered for five seconds. */
  undo?: () => void;
}

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const show = useCallback((msg: string, undo?: () => void) => setToast({ id: Date.now(), msg, undo }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 5000 : 2400);
    return () => clearTimeout(t);
  }, [toast]);
  const close = useCallback(() => setToast(null), []);
  return { toast, show, close };
}

export function Toast({ toast, onClose, raised }: { toast: ToastState | null; onClose: () => void; raised?: boolean }) {
  return (
    <div aria-live="polite" role="status" className={`no-print pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 ${raised ? "bottom-44 sm:bottom-32" : "bottom-6"}`}>
      {toast && (
        <div key={toast.id} className="rise flex items-center gap-2 rounded-control bg-fg px-3.5 py-2.5 text-13 font-medium text-canvas shadow-float">
          <Check size={14} aria-hidden /> {toast.msg}
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo!();
                onClose();
              }}
              className="pointer-events-auto -my-1 ml-1 min-h-6 rounded-mark px-1.5 underline underline-offset-2 focus-visible:outline-canvas"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
