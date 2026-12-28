import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { Tooltip } from "./tooltip";

const VARIANTS = {
  primary: "bg-accent text-accent-fg hover:bg-accent-hover active:scale-[0.98]",
  secondary: "border border-line bg-surface text-fg hover:bg-subtle active:translate-y-px",
  ghost: "text-muted hover:bg-subtle hover:text-fg active:translate-y-px",
  destructive: "text-muted hover:bg-missing-tint hover:text-missing active:translate-y-px",
};
const SIZES = {
  sm: "h-7 gap-1.5 px-2.5 text-13",
  md: "h-9 gap-2 px-3.5 text-14",
  icon: "size-9",
  "icon-sm": "size-7",
};

type Props = ComponentProps<"button"> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  /** Style the child element (a link, for example) as this button. */
  asChild?: boolean;
};

const BASE =
  "inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap [&_svg]:shrink-0 rounded-control font-medium transition-[color,background-color,border-color,opacity,scale] disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50";

export function Button({ variant = "secondary", size = "md", asChild, className = "", ...props }: Props) {
  const Tag = asChild ? Slot.Root : "button";
  return <Tag type={asChild ? undefined : "button"} className={`${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`} {...props} />;
}

/** An icon on its own always has a name, and shows it in a tooltip. */
export function IconButton({ label, hint, small, ...props }: Omit<Props, "asChild" | "size"> & { label: string; hint?: string; small?: boolean }) {
  return (
    <Tooltip text={hint ?? label}>
      <Button variant="ghost" size={small ? "icon-sm" : "icon"} aria-label={label} {...props} />
    </Tooltip>
  );
}
