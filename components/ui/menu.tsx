"use client";

import { Check } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

export function Menu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <M.Root modal={false}>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align="end" sideOffset={6} collisionPadding={8} className="pop no-print z-50 min-w-48 rounded-card border border-line bg-surface p-1 shadow-float">
          {children}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

const ITEM = "flex h-8 cursor-pointer select-none items-center gap-2 rounded-mark px-2 text-13 text-fg outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-60 data-[highlighted]:bg-subtle";

/** An on/off setting in a menu. */
export function MenuCheck({ children, ...props }: ComponentProps<typeof M.CheckboxItem>) {
  return (
    <M.CheckboxItem className={`${ITEM} justify-between gap-4`} {...props}>
      {children}
      <span className="flex size-4 items-center justify-center rounded-mark border border-field" aria-hidden>
        <M.ItemIndicator>
          <Check size={12} strokeWidth={3} />
        </M.ItemIndicator>
      </span>
    </M.CheckboxItem>
  );
}
export const MenuLine = () => <M.Separator className="my-1 h-px bg-line" />;

export function MenuItem({ className = "", ...props }: ComponentProps<typeof M.Item>) {
  return (
    <M.Item
      className={`${ITEM} ${className}`}
      {...props}
    />
  );
}
