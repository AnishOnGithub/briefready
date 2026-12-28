"use client";

import { Popover as P } from "radix-ui";
import type { ReactNode } from "react";
import { Tooltip } from "./tooltip";

/**
 * A small floating panel next to its trigger. Close buttons inside go in <PopoverClose asChild>.
 * `hint` shows on hover and focus, before the panel is opened.
 */
export function Popover({ trigger, label, hint, children }: { trigger: ReactNode; label: string; hint?: ReactNode; children: ReactNode }) {
  const button = <P.Trigger asChild>{trigger}</P.Trigger>;
  return (
    <P.Root>
      {hint ? <Tooltip text={hint}>{button}</Tooltip> : button}
      <P.Portal>
        <P.Content aria-label={label} sideOffset={6} align="start" collisionPadding={12} className="pop pop-from no-print z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-card border border-line bg-surface p-4 text-13 shadow-float">
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
export const PopoverClose = P.Close;
