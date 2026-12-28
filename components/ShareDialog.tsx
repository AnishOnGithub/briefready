"use client";

import { Link2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { briefToText } from "@/lib/brief";
import { copyText } from "@/lib/clipboard";
import { letterhead, useDetails } from "@/lib/details";
import { encodeShared, LONG_LINK, pack, SHARE_PATH } from "@/lib/share";
import type { BriefReadyState } from "@/lib/use-briefready";
import { Button } from "./ui/button";
import { CopyButton } from "./ui/copy-button";
import { Dialog } from "./ui/dialog";
import { Checkbox, Input } from "./ui/field";

/** Makes a link that carries the brief itself. Says who can read it before there is one. */
export function ShareDialog({ s, open, onClose, onToast }: { s: BriefReadyState; open: boolean; onClose: () => void; onToast: (m: string) => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Share read-only brief">
      {/* Mounted when it opens, so an earlier link never stands for a later brief. */}
      <Share s={s} onToast={onToast} />
    </Dialog>
  );
}

function Share({ s, onToast }: { s: BriefReadyState; onToast: (m: string) => void }) {
  const details = useDetails();
  const [original, setOriginal] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const by = letterhead(details, undefined, new Date(0))?.title || undefined;

  const create = async () => {
    const text = [s.analysedText, s.analysedReply].filter(Boolean).join("\n\n");
    const hash = await encodeShared(pack({ brief: s.brief, questions: s.questions, by, to: s.clientName, original: original ? { text, items: s.items } : undefined }));
    setFailed(hash === null);
    setLink(hash && `${location.origin}${SHARE_PATH}${hash}`);
  };
  const copy = async (text: string, done: string) => {
    const ok = await copyText(text);
    onToast(ok ? done : "Copy failed: please select and copy manually");
    return ok;
  };
  const long = link !== null && link.length > LONG_LINK;
  const copyBrief = <CopyButton variant="primary" label="Copy brief" onCopy={() => copy(briefToText(s.brief, "plain"), "Brief copied as plain text")} />;

  return (
    <div className="space-y-4">
      <p className="flex gap-2 rounded-control bg-unclear-tint px-3 py-2 text-13 text-unclear">
        <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
        Anyone with this link can read the brief. Don’t include anything private.
      </p>
      <p className="text-13 text-muted">
        The client sees the brief and the open questions, can type answers and copy them back to you. The brief travels inside the link: nothing is stored on a server, and a link you have sent can’t be taken back.
        {by && ` It names ${by} as the sender.`}
      </p>
      <label className="flex cursor-pointer items-start gap-2 text-13">
        <Checkbox
          className="mt-0.5"
          checked={original}
          onChange={(e) => {
            setOriginal(e.target.checked);
            setLink(null);
            setFailed(false);
          }}
        />
        Include the original request and the quotes
      </label>
      <div role="status" className="space-y-3">
        {link && (
          <>
            <Input readOnly aria-label="Link to the brief" value={link} onFocus={(e) => e.target.select()} className="w-full font-mono text-12" />
            {long && (
              <p className="text-13 text-unclear">
                This link is {link.length.toLocaleString("en")} characters long. Some chat and email apps cut links after about {LONG_LINK.toLocaleString("en")}. Copy the brief instead, or try the link first.
              </p>
            )}
          </>
        )}
        {failed && <p className="text-13 text-unclear">No link could be made: the brief is too long for one, or this browser is too old. Copy the brief instead.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {!link && !failed && (
          <Button variant="primary" onClick={() => void create()}>
            <Link2 size={14} aria-hidden /> Create link
          </Button>
        )}
        {(long || failed) && copyBrief}
        {link && <CopyButton variant={long ? "secondary" : "primary"} label={long ? "Copy link anyway" : "Copy link"} onCopy={() => copy(link, "Link copied")} />}
      </div>
    </div>
  );
}
