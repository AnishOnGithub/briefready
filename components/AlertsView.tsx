"use client";

import { BellRing, CircleCheck, Mail, Plus } from "lucide-react";
import type { CSSProperties } from "react";
import { useFirst } from "@/lib/motion";
import { changeRequestNote } from "@/lib/scope";
import { messageNumber } from "@/lib/thread";
import type { BriefVersion, ScopeAlert } from "@/lib/types";
import { Badge, EmptyState, ProChip } from "./ui/bits";
import { Button } from "./ui/button";
import { Flip } from "./ui/flip";
import { CopyButton } from "./ui/copy-button";

interface Props {
  alerts: ScopeAlert[];
  /** The latest agreed version, if any. */
  agreed?: BriefVersion;
  /** The messages checked just now: their alerts arrive one by one, once. */
  fresh: string[];
  /** Has any message been checked since? */
  checked: boolean;
  settle: (id: string, s: ScopeAlert["status"]) => void;
  onCopyNote: (text: string) => Promise<boolean>;
}

const TYPE = { added: { name: "Added", tone: "confirmed" }, changed: { name: "Changed", tone: "unclear" }, removed: { name: "Removed", tone: "missing" } } as const;
const WHAT: Record<ScopeAlert["what"], string> = { feature: "Feature", deadline: "Deadline", budget: "Budget", pages: "Pages", platforms: "Platforms" };
const accept = (a: ScopeAlert) => (a.type === "removed" ? "Remove from the brief" : a.hedged && a.what === "feature" ? "Add as unclear" : a.what === "feature" || a.type === "added" ? "Add to the brief" : a.after ? "Update the brief" : "Mark as unclear");

export function AlertsView({ alerts, agreed, fresh, checked, settle, onCopyNote }: Props) {
  const first = useFirst(fresh.length > 0 ? fresh : null, "alerts");
  const agreedVersion = agreed?.v;
  if (agreedVersion === undefined)
    return (
      <EmptyState icon={<BellRing size={16} aria-hidden />} title="Alerts start after an agreement">
        Mark the brief as agreed. Then paste each new client message: anything that adds to, changes or removes from the agreed brief shows up here.
      </EmptyState>
    );
  if (alerts.length === 0)
    return checked ? (
      <EmptyState icon={<CircleCheck size={16} aria-hidden />} title="No changes found">
        The new messages don’t change the brief you agreed.
      </EmptyState>
    ) : (
      <EmptyState icon={<BellRing size={16} aria-hidden />} title={`Watching version ${agreedVersion}`}>
        Paste the client’s next message under the request. It is compared with the agreed brief.
      </EmptyState>
    );

  const arrived = alerts.filter((a) => fresh.includes(a.messageId)).map((a) => a.id);
  const live = alerts.filter((a) => a.status !== "dismissed");
  const note = changeRequestNote(alerts, agreedVersion);
  return (
    <div>
      <Flip trigger={alerts}>
        <ul className="space-y-3">
          {alerts.map((a) => {
            const n = first ? arrived.indexOf(a.id) : -1;
            const at = (ms: number) => (n < 0 ? undefined : ({ "--d": `${n * 80 + ms}ms` }) as CSSProperties);
            const open = a.status === "open";
            return (
            <li key={a.id} id={`alert-${a.id}`} tabIndex={-1} data-flip={a.id} data-pulse-box className={`relative isolate rounded-card p-4 ${n < 0 ? "" : "demo-in"}`} style={at(0)}>
              <div aria-hidden data-flip={`frame-${a.id}`} data-flip-stretch="inside" className={`absolute inset-0 -z-10 rounded-card border border-line ${a.status === "dismissed" ? "bg-canvas" : ""}`} />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={TYPE[a.type].tone}>
                  {a.type === "added" && <Plus size={12} strokeWidth={2.6} aria-hidden className={n < 0 ? "" : "badge-in"} style={at(200)} />}
                  {TYPE[a.type].name}
                </Badge>
                <span className="text-14 font-semibold">{WHAT[a.what]}</span>
                {a.hedged && <Badge>Not decided</Badge>}
                <span className="ml-auto text-12 text-muted">message {messageNumber(a.messageId)}</span>
              </div>
              {(open || !(a.before || a.after)) && <p className="mt-2 max-w-prose font-serif text-16 italic">“{a.quote}”</p>}
              {(a.before || a.after) && (
                <p className="mt-1.5 text-13">
                  {a.before && (
                    <span className={`text-muted ${a.type === "added" ? "" : `strike ${n < 0 ? "" : "strike-in"}`}`} style={at(220)}>
                      {a.before}
                    </span>
                  )}
                  {a.before && a.after && <span aria-label="became"> → </span>}
                  {a.after && (
                    <span className={`font-medium ${n < 0 ? "" : "fade-in"}`} style={at(420)}>
                      {a.after}
                    </span>
                  )}
                </p>
              )}
              {open && <p className="mt-1.5 text-13 text-muted">{a.effect}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {open ? (
                  <>
                    <Button size="sm" onClick={() => settle(a.id, "accepted")}>
                      {accept(a)}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => settle(a.id, "dismissed")}>
                      Dismiss
                    </Button>
                  </>
                ) : a.status === "accepted" ? (
                  <span className="flex h-7 items-center gap-1.5 text-13 text-confirmed">
                    <CircleCheck size={14} aria-hidden /> In the brief
                  </span>
                ) : (
                  <>
                    <span className="text-13 text-muted">Dismissed</span>
                    <Button size="sm" variant="ghost" onClick={() => settle(a.id, "open")}>
                      Reopen
                    </Button>
                  </>
                )}
              </div>
            </li>
            );
          })}
        </ul>
      </Flip>
      {live.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h3 className="flex items-center gap-2 text-14 font-semibold">
            Change-request note <ProChip />
          </h3>
          <p className="mt-0.5 text-13 text-muted">A short message to the client that lists these changes.</p>
          <pre className="mt-3 whitespace-pre-wrap break-words rounded-control border border-line bg-canvas p-3 font-sans text-13">{note}</pre>
          <CopyButton variant="primary" className="mt-3" icon={<Mail size={14} aria-hidden />} label="Copy change-request note" onCopy={() => onCopyNote(note)} />
        </div>
      )}
    </div>
  );
}
