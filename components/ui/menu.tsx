"use client";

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

export function MenuItem({ className = "", ...props }: ComponentProps<typeof M.Item>) {
  return (
    <M.Item
      className={`flex h-8 cursor-pointer select-none items-center gap-2 rounded-mark px-2 text-13 text-fg outline-none data-[highlighted]:bg-subtle ${className}`}
      {...props}
    />
  );
}
