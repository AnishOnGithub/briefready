import { aiReady, PROVIDER_LABEL, type HealthState } from "@/lib/use-health";

function statusOf(health: HealthState): { dot: string; text: string } {
  if (health === undefined) return { dot: "bg-rule-strong", text: "Checking service…" };
  if (health === null) return { dot: "bg-missing", text: "Server unreachable" };
  if (aiReady(health) && health.provider) return { dot: "bg-confirmed", text: `AI ready (${PROVIDER_LABEL[health.provider]})` };
  return { dot: "bg-unclear", text: health.unavailable === "region" ? "Rule-based only (AI not offered in your country yet)" : "Rule-based only" };
}

export function Footer({ health }: { health: HealthState }) {
  const { dot, text } = statusOf(health);
  return (
    <footer className="no-print mt-auto border-t border-rule">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3 text-xs text-ink-3 md:px-8">
        <span className="flex items-center gap-2" role="status" aria-live="polite">
          <span className={`inline-block h-2 w-2 rounded-full ${dot}`} aria-hidden />
          {text}
        </span>
        <span>Draft for review. BriefReady never sends anything to your client.</span>
      </div>
    </footer>
  );
}
