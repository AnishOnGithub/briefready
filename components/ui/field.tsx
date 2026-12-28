import { Switch as S } from "radix-ui";
import type { ComponentProps } from "react";

const FIELD =
  "rounded-control border border-field bg-surface text-fg transition-colors focus-visible:border-accent focus-visible:outline-1 focus-visible:outline-offset-0 aria-invalid:border-missing aria-invalid:outline-missing";

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`${FIELD} h-9 px-2.5 text-14 ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: ComponentProps<"textarea">) {
  return <textarea className={`${FIELD} w-full resize-y px-3 py-2 text-14 ${className}`} {...props} />;
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select className={`${FIELD} h-8 px-2 text-13 ${className}`} {...props} />;
}

export function Checkbox({ className = "", ...props }: Omit<ComponentProps<"input">, "type">) {
  return <input type="checkbox" className={`size-4 shrink-0 cursor-pointer accent-accent ${className}`} {...props} />;
}

export function Switch({ className = "", ...props }: ComponentProps<typeof S.Root>) {
  return (
    <S.Root className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-field bg-subtle px-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60 data-[state=checked]:border-accent data-[state=checked]:bg-accent ${className}`} {...props}>
      <S.Thumb className="size-3.5 rounded-full bg-field transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:bg-accent-fg" />
    </S.Root>
  );
}
