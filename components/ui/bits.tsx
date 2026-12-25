import type { ComponentProps, ReactNode } from "react";

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`rounded-card border border-line bg-surface ${className}`} {...props} />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-mark border border-line bg-subtle px-1.5 font-mono text-12 text-muted">{children}</kbd>;
}

const TONES = {
  neutral: "bg-subtle text-muted",
  accent: "bg-accent-tint text-accent",
  confirmed: "bg-confirmed-tint text-confirmed",
  unclear: "bg-unclear-tint text-unclear",
  missing: "bg-missing-tint text-missing",
};

/** Small round chip for a status or a short fact. */
export function Badge({ tone = "neutral", className = "", ...props }: ComponentProps<"span"> & { tone?: keyof typeof TONES }) {
  return <span className={`inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full px-2 text-12 font-medium ${TONES[tone]} ${className}`} {...props} />;
}

/** Marks what would belong to the paid plan. Everything is open during the preview. */
export function ProChip() {
  return (
    <span title="Part of Pro. Free during the preview." className="inline-flex h-[18px] items-center rounded-mark border border-accent px-1 font-mono text-12 font-medium text-accent">
      PRO
    </span>
  );
}

/** Grey shape in the place of content that is on its way. Hidden from screen readers. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton rounded-mark ${className}`} />;
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-card border border-dashed border-line px-4 py-4">
      {icon && <span className="mt-0.5 text-muted">{icon}</span>}
      <div>
        <p className="text-14 font-medium">{title}</p>
        {children && <div className="mt-0.5 text-13 text-muted">{children}</div>}
      </div>
    </div>
  );
}
