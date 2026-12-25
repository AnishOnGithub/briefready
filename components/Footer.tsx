import { aiStatus, type HealthState } from "@/lib/use-health";
import { StatusDot } from "./StatusDot";

export function Footer({ health }: { health: HealthState }) {
  const { tone, text } = aiStatus(health);
  return (
    <footer className="no-print mt-auto border-t border-line">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-4 text-13 text-muted md:px-6">
        <span className="flex items-center gap-2" role="status" aria-live="polite">
          <StatusDot tone={tone} />
          {text}
        </span>
        <span>Every review is a draft. BriefReady never contacts your client.</span>
      </div>
    </footer>
  );
}
