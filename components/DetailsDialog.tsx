"use client";

import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { details, MAX_LOGO_KB, NO_DETAILS, readLogo, useDetails, type Details } from "@/lib/details";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Input } from "./ui/field";

const FIELDS: { key: "name" | "business" | "contact" | "website"; label: string; auto: string }[] = [
  { key: "name", label: "Your name", auto: "name" },
  { key: "business", label: "Business name", auto: "organization" },
  { key: "contact", label: "Email or phone", auto: "email" },
  { key: "website", label: "Website", auto: "url" },
];

/** What stands at the top and bottom of a printed or downloaded brief. Saved as it is typed. */
export function DetailsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const d = useDetails();
  const file = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const [refused, setRefused] = useState(false);
  const save = (next: Details) => setRefused(!details.write(next));
  const any = Boolean(d.logo) || FIELDS.some((f) => d[f.key]);

  return (
    <Dialog open={open} onClose={onClose} title="Your details" description="For the header and footer of the printed brief and the .md download. Kept only in this browser.">
      <div className="space-y-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="block text-13 font-medium">
            {f.label}
            <Input className="mt-1 w-full font-normal" autoComplete={f.auto} maxLength={120} value={d[f.key]} onChange={(e) => save({ ...d, [f.key]: e.target.value })} />
          </label>
        ))}
        <div>
          <p className="text-13 font-medium">Logo</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {d.logo && (
              // Printed on white, so shown on white. A data URL gains nothing from next/image.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.logo} alt="Your logo" className="h-10 max-w-32 rounded-mark border border-line bg-white object-contain p-1" />
            )}
            <Button size="sm" onClick={() => file.current?.click()} aria-describedby="logo-limits">
              <Upload size={14} aria-hidden /> {d.logo ? "Change logo" : "Upload logo"}
            </Button>
            {d.logo && (
              <Button size="sm" variant="ghost" onClick={() => save({ ...d, logo: undefined })}>
                Remove logo
              </Button>
            )}
            <span id="logo-limits" className="text-12 text-muted">
              PNG or SVG, up to {MAX_LOGO_KB} KB
            </span>
          </div>
          <input
            ref={file}
            type="file"
            accept="image/png,image/svg+xml"
            className="hidden"
            aria-label="Logo file"
            onChange={async (e) => {
              const chosen = e.target.files?.[0];
              e.target.value = "";
              if (!chosen) return;
              const read = await readLogo(chosen);
              setProblem("problem" in read ? read.problem : "");
              if ("logo" in read) save({ ...details.read(), logo: read.logo });
            }}
          />
        </div>
        <div role="status" className="text-13 text-unclear">
          {problem && <p>{problem}</p>}
          {refused && <p>This browser’s storage is full or blocked. Your details last until you close the page.</p>}
        </div>
        <div className="flex justify-between gap-2 border-t border-line pt-4">
          <Button size="sm" variant="ghost" disabled={!any} onClick={() => (setProblem(""), save(NO_DETAILS))}>
            Remove all
          </Button>
          <Button size="sm" variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
