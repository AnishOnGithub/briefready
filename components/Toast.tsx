"use client";

import { Check } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

export function useToast() {
  const [toast, setToast] = useState<{ id: number; msg: string } | null>(null);
  const show = useCallback((msg: string) => setToast({ id: Date.now(), msg }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);
  return { toast, show };
}

export function Toast({ toast, raised }: { toast: { id: number; msg: string } | null; raised?: boolean }) {
  return (
    <div aria-live="polite" role="status" className={`no-print pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 ${raised ? "bottom-44 sm:bottom-32" : "bottom-6"}`}>
      {toast && (
        <div key={toast.id} className="rise flex items-center gap-2 rounded-control bg-fg px-3.5 py-2.5 text-13 font-medium text-canvas shadow-float">
          <Check size={14} aria-hidden /> {toast.msg}
        </div>
      )}
    </div>
  );
}
