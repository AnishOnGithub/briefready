"use client";

import { History, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { MAX_SAVED, MAX_TITLE, renameReview, type SavedReview, type Shelf } from "@/lib/saved-reviews";
import { Badge, EmptyState } from "./ui/bits";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Input, Switch } from "./ui/field";

export const KEEP_NOTICE = "Saved only in this browser. Anyone using this device can see them. Turn off or delete anytime.";
const when = (at: number) => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

interface Props {
  open: boolean;
  onClose: () => void;
  shelf: Shelf;
  /** Set when the browser refused to store anything. */
  blocked: boolean;
  /** The switch was just turned off: what about the reviews already saved? */
  asking: boolean;
  onAnswered: () => void;
  onKeep: (on: boolean) => void;
  /** The review on screen. */
  current?: string;
  /** An analysis is running: nothing can be opened under it. */
  busy: boolean;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onDeleteAll: () => void;
}

/** Recent reviews: kept on this device, only when the user asks for it. */
export function ReviewsDialog({ open, onClose, shelf, blocked, asking, onAnswered, onKeep, current, busy, onOpen, onDelete, onDeleteAll }: Props) {
  const [sure, setSure] = useState(false);
  const n = shelf.list.length;
  const close = () => {
    setSure(false);
    onAnswered();
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} title="Recent reviews" drawer>
      <div className="px-5 pb-5">
        <label className="flex items-center justify-between gap-4 border-t border-line py-4">
          <span className="font-medium">Keep my reviews on this device</span>
          <Switch checked={shelf.keep} onCheckedChange={onKeep} aria-label="Keep my reviews on this device" />
        </label>
        <div role="status">
          {blocked && <p className="mb-4 rounded-control bg-unclear-tint px-3 py-2 text-13 text-unclear">This browser’s storage is full or blocked, so nothing new is saved. The review on screen still works.</p>}
          {shelf.keep && <p className="mb-4 text-13 text-muted">{KEEP_NOTICE}</p>}
          {asking && n > 0 && (
            <div className="mb-4 rounded-card border border-line p-4">
              <p className="font-medium">{n === 1 ? "Delete the saved review too?" : `Delete the ${n} saved reviews too?`}</p>
              <p className="mt-0.5 text-13 text-muted">Nothing new is saved from now on.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="destructive" onClick={onDeleteAll}>
                  Delete {n === 1 ? "it" : "them"}
                </Button>
                <Button size="sm" onClick={onAnswered}>
                  Keep {n === 1 ? "it" : "them"}
                </Button>
              </div>
            </div>
          )}
        </div>

        {n === 0 ? (
          <EmptyState icon={<History size={16} aria-hidden />} title="No saved reviews">
            {shelf.keep ? "Your next review appears here." : "Reviews are not kept. They are gone when you close the tab."}
          </EmptyState>
        ) : (
          <>
            <ul aria-label="Saved reviews" className="divide-y divide-line border-y border-line">
              {shelf.list.map((r) => (
                <Row key={r.id} review={r} current={r.id === current} busy={busy} onOpen={() => onOpen(r.id)} onDelete={() => onDelete(r.id)} />
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-13 text-muted">
              <span>
                {n} of {MAX_SAVED}. After that, the oldest goes first.
              </span>
              {!asking &&
                (sure ? (
                  <span className="flex gap-2">
                    <Button size="sm" variant="destructive" onClick={() => (setSure(false), onDeleteAll())}>
                      Yes, delete all
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setSure(false)}>
                      Cancel
                    </Button>
                  </span>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setSure(true)}>
                    Delete all
                  </Button>
                ))}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

function Row({ review: r, current, busy, onOpen, onDelete }: { review: SavedReview; current: boolean; busy: boolean; onOpen: () => void; onDelete: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    if (draft !== null) renameReview(r.id, draft);
    setDraft(null);
  };
  return (
    <li className="flex items-start gap-1 py-3">
      <div className="min-w-0 flex-1">
        {draft === null ? (
          <button type="button" disabled={busy} onClick={onOpen} className="block max-w-full truncate rounded-mark text-left text-14 font-medium hover:underline disabled:cursor-not-allowed disabled:opacity-60" aria-label={`Open: ${r.title}`} title={r.title}>
            {r.title}
          </button>
        ) : (
          <Input
            data-inline-edit
            autoFocus
            aria-label={`New name for: ${r.title}`}
            maxLength={MAX_TITLE}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              if (e.key === "Escape") setDraft(null);
            }}
            className="w-full"
          />
        )}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-13 text-muted">
          <span>{when(r.at)}</span>
          <span>· {r.percent}% confirmed</span>
          {r.alerts > 0 && <Badge tone="unclear">{r.alerts === 1 ? "1 open alert" : `${r.alerts} open alerts`}</Badge>}
          {current && <Badge>On screen</Badge>}
        </p>
      </div>
      <Button variant="ghost" size="icon-sm" aria-label={`Rename: ${r.title}`} onClick={() => setDraft(r.title)}>
        <Pencil size={14} aria-hidden />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label={`Delete: ${r.title}`} onClick={onDelete}>
        <Trash2 size={14} aria-hidden />
      </Button>
    </li>
  );
}
