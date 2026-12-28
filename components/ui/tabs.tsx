"use client";

import { Tabs as T } from "radix-ui";
import type { ComponentProps } from "react";
import { slideMark } from "@/lib/motion";

export const Tabs = T.Root;

export function TabPanel({ className = "", ...props }: ComponentProps<typeof T.Content>) {
  return <T.Content className={`fade ${className}`} {...props} />;
}

export function TabList({ className = "", ...props }: ComponentProps<typeof T.List>) {
  return <T.List ref={slideMark} className={`flex overflow-x-auto border-b border-line px-2 ${className}`} {...props} />;
}

export function Tab({ className = "", children, ...props }: ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={`group relative -mb-px flex h-11 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-1.5 text-13 sm:px-2.5 font-medium text-muted transition-colors -outline-offset-2 hover:text-fg data-[state=active]:text-fg ${className}`}
      {...props}
    >
      {children}
      <span aria-hidden data-mark className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-accent opacity-0 group-data-[state=active]:opacity-100" />
    </T.Trigger>
  );
}
