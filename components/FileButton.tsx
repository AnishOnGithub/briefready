"use client";

import { FileUp } from "lucide-react";
import { useRef, useState } from "react";
import { ACCEPT, readFile } from "@/lib/read-file";
import { Button } from "./ui/button";

export type FileNote = { text: string; bad?: boolean } | null;

/** Reads a file in the browser and hands over its text. */
export function FileButton({ onText, onNote }: { onText: (text: string) => void; onNote: (n: FileNote) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" aria-disabled={busy} onClick={() => !busy && input.current?.click()}>
        <FileUp size={14} aria-hidden /> {busy ? "Reading…" : "Upload file"}
      </Button>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="hidden"
        aria-label="Request file"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          onNote(null);
          const read = await readFile(file);
          setBusy(false);
          if ("problem" in read) return onNote({ text: read.problem, bad: true });
          onText(read.text);
          onNote({ text: read.note });
        }}
      />
    </>
  );
}
