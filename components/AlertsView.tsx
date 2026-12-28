"use client";

import { BellRing, CircleCheck, Mail } from "lucide-react";
import { changeRequestNote } from "@/lib/scope";
import { messageNumber } from "@/lib/thread";
import type { ScopeAlert } from "@/lib/types";
import { Badge, EmptyState, ProChip } from "./ui/bits";
import { Button } from "./ui/button";
import { CopyButton } from "./ui/copy-button";

interface Props {
  alerts: ScopeAlert[];
  /** The latest agreed version, if any. */
  agreedVersion?: number;
  /** Has any message been checked since? */
  checked: boolean;
  settle: (id: string, s: ScopeAlert["status"]) => void;
  onCopyNote: (text: string) => Promise<boolean>;
}

const TYPE = { added: { name: "Added", tone: "confirmed" }, changed: { name: "Changed", tone: "unclear" }, removed: { name: "Removed", tone: "missing" } } as const;
const WHAT: Record<ScopeAlert["what"], string> = { feature: "Feature", deadline: "Deadline", budget: "Budget", pages: "Pages", platforms: "Platforms" };
const accept = (a: ScopeAlert) => (a.type === "removed" ? "Remove from the brief" : a.hedged && a.what === "feature" ? "Add as unclear" : a.what === "feature" || a.type === "added" ? "Add to the brief" : a.after ? "Update the brief" : "Mark as unclear");

export function AlertsView({ alerts, agreedVersion, checked, settle, onCopyNote }: Props) {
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

  const live = alerts.filter((a) => a.status !== "dismissed");
  const note = changeRequestNote(alerts, agreedVersion);
  return (
    <div>
      <ul className="space-y-3">
        {alerts.map((a) => (
          <li key={a.id} id={`alert-${a.id}`} tabIndex={-1} className={`rise rounded-card border border-line p-4 ${a.status === "dismissed" ? "bg-canvas" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={TYPE[a.type].tone}>{TYPE[a.type].name}</Badge>
              <span className="text-14 font-semibold">{WHAT[a.what]}</span>
              {a.hedged && <Badge>Not decided</Badge>}
              <span className="ml-auto text-12 text-muted">message {messageNumber(a.messageId)}</span>
            </div>
            <p className="mt-2 max-w-prose font-serif text-16 italic">“{a.quote}”</p>
            {(a.before || a.after) && (
              <p className="mt-1.5 text-13">
                {a.before && <span className="text-muted">{a.before}</span>}
                {a.before && a.after && <span aria-label="became"> → </span>}
                {a.after && <span className="font-medium">{a.after}</span>}
              </p>
            )}
            <p className="mt-1.5 text-13 text-muted">{a.effect}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {a.status === "open" ? (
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
        ))}
      </ul>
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
