"use client";

import { Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import { CATEGORY_NAMES, CATEGORY_ORDER, PROJECT_TYPE_NAMES } from "@/lib/categories";
import { downloadText } from "@/lib/clipboard";
import { exportOwn, importOwn, MAX_OWN, newOwnId, ownQuestion, ownStore, type OwnItem } from "@/lib/own-checklist";
import { PROJECT_TYPES } from "@/lib/schemas";
import type { Category } from "@/lib/types";
import { Badge } from "./ui/bits";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Checkbox, Input, Select, Switch } from "./ui/field";

type Draft = Omit<OwnItem, "id" | "on"> & { id?: string };
const NEW: Draft = { title: "", question: "", category: "constraints", types: [...PROJECT_TYPES], blocks: false };

/** The user's own standard points. Changes reach the review on screen when the window closes. */
export function OwnChecklistDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const items = useSyncExternalStore(ownStore.subscribe, ownStore.read, ownStore.empty);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [note, setNote] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const full = items.length >= MAX_OWN;
  const save = (next: OwnItem[], said = "") => setNote(ownStore.write(next) ? said : "This browser’s storage is full or blocked. Your checklist lasts until you close the page.");
  const change = (id: string, patch: Partial<OwnItem>) => save(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const close = () => {
    setDraft(null);
    setNote("");
    onClose();
  };
  const done = () => {
    if (!draft?.title.trim() || draft.types.length === 0) return;
    const { id, ...rest } = { ...draft, title: draft.title.trim(), question: draft.question.trim() };
    if (id) change(id, rest);
    else save([...items, { id: newOwnId(items), ...rest, on: true }], "Added to your checklist");
    setDraft(null);
  };

  return (
    <Dialog open={open} onClose={close} title="My checklist" description="Points you always want settled. Those switched on are added to every matching review, with their question. Kept only in this browser." wide>
      <ul aria-label="My checklist" className="divide-y divide-line border-y border-line">
        {items.map((i) => (
          <li key={i.id} className="flex items-start gap-3 py-3">
            <Switch checked={i.on} onCheckedChange={(on) => change(i.id, { on })} aria-label={`Use: ${i.title}`} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {i.title} {i.blocks && <Badge tone="missing">Blocks quote</Badge>}
              </p>
              <p className="text-13 text-muted">“{ownQuestion(i)}”</p>
              <p className="mt-0.5 text-12 text-muted">
                {i.types.length === PROJECT_TYPES.length ? "All project types" : i.types.map((t) => PROJECT_TYPE_NAMES[t]).join(", ")} · {CATEGORY_NAMES[i.category]}
              </p>
            </div>
            <Button variant="ghost" size="icon-sm" aria-label={`Edit: ${i.title}`} onClick={() => setDraft(i)}>
              <Pencil size={14} aria-hidden />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={`Delete: ${i.title}`} onClick={() => save(items.filter((x) => x.id !== i.id), "Deleted")}>
              <Trash2 size={14} aria-hidden />
            </Button>
          </li>
        ))}
        {items.length === 0 && <li className="py-4 text-13 text-muted">Nothing here yet.</li>}
      </ul>

      {draft ? (
        <form
          data-inline-edit
          className="mt-4 space-y-3 rounded-card border border-line p-4"
          onSubmit={(e) => {
            e.preventDefault();
            done();
          }}
          onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
        >
          <label className="block text-13 font-medium">
            Title
            <Input autoFocus className="mt-1 w-full font-normal" maxLength={80} placeholder="e.g. Who sends the photos?" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className="block text-13 font-medium">
            Question for the client
            <Input className="mt-1 w-full font-normal" maxLength={160} placeholder="Left empty, the title is asked" value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} />
          </label>
          <fieldset>
            <legend className="text-13 font-medium">Project types</legend>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2 text-13">
              {PROJECT_TYPES.map((t) => (
                <label key={t} className="flex cursor-pointer items-center gap-1.5">
                  <Checkbox checked={draft.types.includes(t)} onChange={(e) => setDraft({ ...draft, types: PROJECT_TYPES.filter((x) => (x === t ? e.target.checked : draft.types.includes(x))) })} />
                  {PROJECT_TYPE_NAMES[t]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-13">
            <label className="flex items-center gap-2">
              Section of the brief
              <Select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as Category })}>
                {CATEGORY_ORDER.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_NAMES[c]}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox checked={draft.blocks} onChange={(e) => setDraft({ ...draft, blocks: e.target.checked })} />
              Blocks the quote
            </label>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="primary" disabled={!draft.title.trim() || draft.types.length === 0}>
              {draft.id ? "Save" : "Add"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" disabled={full} onClick={() => setDraft(NEW)}>
            <Plus size={14} aria-hidden /> Add point
          </Button>
          <Button size="sm" disabled={items.length === 0} onClick={() => downloadText("briefready-checklist.json", exportOwn(items), "application/json")}>
            <Download size={14} aria-hidden /> Export
          </Button>
          <Button size="sm" disabled={full} onClick={() => file.current?.click()}>
            <Upload size={14} aria-hidden /> Import
          </Button>
          {full && <span className="text-12 text-muted">{MAX_OWN} points is the limit</span>}
        </div>
      )}
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Checklist file"
        onChange={async (e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (!chosen) return;
          const read = chosen.size > 100_000 ? { problem: "This file is too large to be a checklist." } : importOwn(await chosen.text(), ownStore.read());
          if ("problem" in read) return setNote(read.problem);
          save(read.items, `${read.added} added${read.skipped ? `, ${read.skipped} already there or over the limit` : ""}`);
        }}
      />
      <p role="status" className="mt-3 min-h-5 text-13 text-muted">
        {note}
      </p>
    </Dialog>
  );
}
