import type { ComponentProps } from "react";
import { SAMPLES, type SampleRequest } from "@/lib/samples";

export function SampleChips({ onPick, onPickThread }: { onPick: (s: SampleRequest) => void; onPickThread: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sample requests">
      <span className="mr-1 text-13 text-muted">Try a sample:</span>
      {SAMPLES.map((s) => (
        <Chip key={s.id} onClick={() => onPick(s)}>
          {s.label}
        </Chip>
      ))}
      <Chip onClick={onPickThread}>WhatsApp conversation</Chip>
    </div>
  );
}

function Chip(props: ComponentProps<"button">) {
  return <button type="button" className="h-7 rounded-full border border-line bg-surface px-3 text-13 font-medium transition-colors hover:bg-subtle active:translate-y-px" {...props} />;
}
