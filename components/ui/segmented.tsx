"use client";

import { RadioGroup } from "radix-ui";
import type { ReactNode } from "react";

/** One choice out of a few. Arrow keys move between options. */
export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <RadioGroup.Root aria-label={label} orientation="horizontal" value={value} onValueChange={(v) => onChange(v as T)} className="inline-flex rounded-control bg-subtle p-0.5">
      {options.map((o) => (
        <RadioGroup.Item
          key={o.value}
          value={o.value}
          className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-mark border border-transparent px-2.5 text-13 font-medium text-muted transition-colors hover:text-fg data-[state=checked]:border-line data-[state=checked]:bg-surface data-[state=checked]:text-fg"
        >
          {o.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
