"use client";

import { Popover as P } from "radix-ui";
import type { ReactNode } from "react";

/** A small floating panel next to its trigger. Close buttons inside go in <PopoverClose asChild>. */
export function Popover({ trigger, label, children }: { trigger: ReactNode; label: string; children: ReactNode }) {
  return (
    <P.Root>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal>
        <P.Content aria-label={label} sideOffset={6} align="start" collisionPadding={12} className="pop no-print z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-card border border-line bg-surface p-4 text-13 shadow-float">
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
export const PopoverClose = P.Close;
