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

export function Toast({ toast }: { toast: { id: number; msg: string } | null }) {
  return (
    <div aria-live="polite" role="status" className="no-print pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      {toast && (
        <div key={toast.id} className="rise flex items-center gap-2 rounded-sm bg-ink px-4 py-2.5 text-sm text-paper shadow-lg">
          <Check size={15} aria-hidden /> {toast.msg}
        </div>
      )}
    </div>
  );
}
