import { CircleCheck, CircleDashed, CircleHelp, type LucideIcon } from "lucide-react";
import { LABEL_NAMES } from "@/lib/categories";
import type { Label } from "@/lib/types";
import { Badge } from "./ui/bits";

export const LABEL_META: Record<Label, { Icon: LucideIcon; text: string; tint: string; bar: string }> = {
  confirmed: { Icon: CircleCheck, text: "text-confirmed", tint: "bg-confirmed-tint", bar: "bg-confirmed" },
  unclear: { Icon: CircleHelp, text: "text-unclear", tint: "bg-unclear-tint", bar: "bg-unclear-solid" },
  missing: { Icon: CircleDashed, text: "text-missing", tint: "bg-missing-tint", bar: "bg-missing" },
};

/** Label shown as icon + text, never colour alone. */
export function LabelBadge({ label }: { label: Label }) {
  const { Icon } = LABEL_META[label];
  return (
    <Badge tone={label}>
      <Icon size={12} strokeWidth={2.4} aria-hidden />
      {LABEL_NAMES[label]}
    </Badge>
  );
}
