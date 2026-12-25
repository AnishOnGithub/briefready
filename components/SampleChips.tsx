import { SAMPLES, type SampleRequest } from "@/lib/samples";

export function SampleChips({ onPick }: { onPick: (s: SampleRequest) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sample requests">
      <span className="mr-1 text-13 text-muted">Try a sample:</span>
      {SAMPLES.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onPick(s)}
          className="h-7 rounded-full border border-line bg-surface px-3 text-13 font-medium transition-colors hover:bg-subtle active:translate-y-px"
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
