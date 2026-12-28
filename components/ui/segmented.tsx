"use client";

import { RadioGroup } from "radix-ui";
import type { ReactNode } from "react";
import { slideMark } from "@/lib/motion";

/** One choice out of a few. Arrow keys move between options. */
export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <RadioGroup.Root ref={slideMark} aria-label={label} orientation="horizontal" value={value} onValueChange={(v) => onChange(v as T)} className="isolate inline-flex rounded-control bg-subtle p-0.5">
      {options.map((o) => (
        <RadioGroup.Item
          key={o.value}
          value={o.value}
          className="group relative inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-mark px-[11px] text-13 font-medium text-muted transition-colors hover:text-fg data-[state=checked]:text-fg"
        >
          {/* Under the words of every option, so it can pass behind them. */}
          <span aria-hidden data-mark className="absolute inset-0 -z-10 rounded-mark border border-line bg-surface opacity-0 group-data-[state=checked]:opacity-100" />
          {o.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
