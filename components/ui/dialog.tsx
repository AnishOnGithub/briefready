"use client";

import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { useRef, type ReactNode } from "react";
import { Button } from "./button";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
  /** Slide in from the right edge and fill the height. */
  drawer?: boolean;
}

export function Dialog({ open, onClose, title, description, children, wide, drawer }: Props) {
  // Dialogs here open from the keyboard or from menus, so focus goes back to wherever it was.
  const before = useRef<Element | null>(null);
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fade no-print fixed inset-0 z-40 bg-overlay" />
        <D.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          onEscapeKeyDown={(e) => {
            // Escape leaves the field being filled in first, not the whole drawer.
            if (e.target instanceof Element && e.target.closest("[data-inline-edit]")) e.preventDefault();
          }}
          onOpenAutoFocus={() => {
            before.current = document.activeElement;
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (before.current instanceof HTMLElement) before.current.focus();
          }}
          className={`no-print fixed z-50 flex flex-col border-line bg-surface shadow-float focus:outline-none ${drawer ? "slide inset-y-0 right-0 w-[min(32rem,calc(100vw-3rem))] border-l" : `pop inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] rounded-card border ${wide ? "max-w-3xl" : "max-w-md"}`}`}
        >
          <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-4">
            <div>
              <D.Title className="text-16 font-semibold">{title}</D.Title>
              {description && <D.Description className="mt-0.5 text-13 text-muted">{description}</D.Description>}
            </div>
            <D.Close asChild>
              {/* No tooltip here: it would take the first press of Escape. */}
              <Button variant="ghost" size="icon-sm" aria-label="Close" className="-mr-1.5">
                <X size={16} aria-hidden />
              </Button>
            </D.Close>
          </div>
          <div className={`min-h-0 overflow-y-auto ${drawer ? "flex-1" : "px-5 pb-5"}`}>{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
