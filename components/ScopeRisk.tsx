import { ChevronRight, Gauge } from "lucide-react";
import type { Risk } from "@/lib/risk";

/** One line in the readiness box, open to the list of warning signs. For the user only: it is in no export. */
export function ScopeRisk({ risk }: { risk: Risk }) {
  const n = risk.signs.length;
  const line = (
    <>
      <Gauge size={15} aria-hidden className={`shrink-0 ${risk.level === "low" ? "text-muted" : "text-unclear"}`} />
      <span>
        Scope risk: <strong className="font-semibold">{risk.level}</strong> · {n === 0 ? "no warning signs" : n === 1 ? "1 warning sign" : `${n} warning signs`}
      </span>
    </>
  );
  if (n === 0) return <p className="mt-3 flex items-center gap-1.5 text-14">{line}</p>;
  return (
    <details className="group/risk mt-3 text-14">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-control py-0.5 hover:underline [&::-webkit-details-marker]:hidden">
        {line}
        <ChevronRight size={14} aria-hidden className="shrink-0 text-muted transition-transform group-open/risk:rotate-90" />
      </summary>
      <ul className="mt-2 space-y-1.5 border-l-2 border-line pl-3 text-13">
        {risk.signs.map((s) => (
          <li key={s.key}>
            <span className="font-medium">{s.title}:</span> {s.quote && <q className="font-serif text-14">{s.quote}</q>} <span className="text-muted">{s.reason}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-12 text-muted">Advice from fixed rules, for you only. It blocks nothing and is in no export.</p>
    </details>
  );
}
