import { CircleCheck, CircleDashed, CircleHelp, type LucideIcon } from "lucide-react";
import { LABEL_NAMES } from "@/lib/categories";
import type { Label } from "@/lib/types";

export const LABEL_META: Record<Label, { Icon: LucideIcon; text: string; wash: string; border: string; bar: string }> = {
  confirmed: { Icon: CircleCheck, text: "text-confirmed", wash: "bg-confirmed-wash", border: "border-confirmed", bar: "bg-confirmed" },
  unclear: { Icon: CircleHelp, text: "text-unclear", wash: "bg-unclear-wash", border: "border-unclear", bar: "bg-unclear-mark" },
  missing: { Icon: CircleDashed, text: "text-missing", wash: "bg-missing-wash", border: "border-missing", bar: "bg-missing" },
};

/** Label shown as icon + text, never colour alone. */
export function LabelBadge({ label, count, size = "sm" }: { label: Label; count?: number; size?: "sm" | "xs" }) {
  const { Icon, text } = LABEL_META[label];
  return (
    <span className={`inline-flex items-center gap-1 font-medium ${text} ${size === "xs" ? "text-xs" : "text-sm"} transition-colors duration-300`}>
      <Icon size={size === "xs" ? 13 : 15} aria-hidden strokeWidth={2.2} />
      {count !== undefined && <span className="tabular-nums">{count}</span>}
      <span>{count !== undefined ? LABEL_NAMES[label].toLowerCase() : LABEL_NAMES[label]}</span>
    </span>
  );
}
