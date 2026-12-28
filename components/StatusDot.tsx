import type { AiStatus } from "@/lib/use-health";

const COLOUR: Record<AiStatus["tone"], string> = { ready: "bg-confirmed", limited: "bg-unclear-solid", down: "bg-missing", loading: "bg-field" };

/** Always shown next to the status in words. */
export function StatusDot({ tone }: { tone: AiStatus["tone"] }) {
  return <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${COLOUR[tone]} ${tone === "loading" ? "waiting" : ""}`} />;
}
