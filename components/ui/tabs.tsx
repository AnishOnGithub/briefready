"use client";

import { Tabs as T } from "radix-ui";
import type { ComponentProps } from "react";

export const Tabs = T.Root;
export const TabPanel = T.Content;

export function TabList({ className = "", ...props }: ComponentProps<typeof T.List>) {
  return <T.List className={`flex overflow-x-auto border-b border-line px-2 ${className}`} {...props} />;
}

export function Tab({ className = "", ...props }: ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={`-mb-px flex h-11 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-1.5 text-13 sm:px-2.5 font-medium text-muted transition-colors -outline-offset-2 hover:text-fg data-[state=active]:border-accent data-[state=active]:text-fg ${className}`}
      {...props}
    />
  );
}
