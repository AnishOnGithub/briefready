"use client";

import { Tooltip as T } from "radix-ui";
import type { ReactNode } from "react";

/** Extra help for pointer and keyboard users. Never the only place something is said. */
export function Tooltip({ text, children }: { text: ReactNode; children: ReactNode }) {
  return (
    <T.Provider delayDuration={400} skipDelayDuration={200}>
      <T.Root>
        <T.Trigger asChild>{children}</T.Trigger>
        <T.Portal>
          <T.Content sideOffset={6} collisionPadding={8} className="fade no-print z-50 max-w-64 rounded-control bg-fg px-2 py-1 text-12 text-canvas shadow-float">
            {text}
          </T.Content>
        </T.Portal>
      </T.Root>
    </T.Provider>
  );
}
