"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "./button";

type Props = Omit<ComponentProps<typeof Button>, "onClick" | "children" | "asChild"> & {
  label: string;
  icon?: ReactNode;
  /** Copies, and says whether it worked. */
  onCopy: () => Promise<boolean>;
};

/** Says "Copied" on the button itself for a moment. Its size and its name stay the same. */
export function CopyButton({ label, icon = <Copy size={14} aria-hidden />, onCopy, className = "", ...props }: Props) {
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(0), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  const swap = "col-start-1 row-start-1 flex items-center gap-1.5 transition-[opacity,transform]";
  return (
    <Button size="sm" className={`justify-items-center ${className}`} {...props} onClick={() => void onCopy().then((ok) => ok && setCopied(Date.now()))}>
      <span className="grid">
        <span className={`${swap} ${copied ? "scale-95 opacity-0" : ""}`}>
          {icon} {label}
        </span>
        <span aria-hidden className={`${swap} justify-center ${copied ? "" : "scale-95 opacity-0"}`}>
          <Check size={14} className={copied ? "draw" : ""} /> Copied
        </span>
      </span>
    </Button>
  );
}
