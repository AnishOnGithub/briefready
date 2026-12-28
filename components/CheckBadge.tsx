"use client";

import { Check as CheckIcon, ScanSearch } from "lucide-react";
import type { ReviewItem } from "@/lib/types";
import { Button } from "./ui/button";
import { Popover, PopoverClose } from "./ui/popover";

/** Said wherever the flag is explained: it catches 38% of the wrong labels (docs/EVAL_RESULTS.md). */
export const CHECK_LIMIT = "These flags catch some wrong labels, not all. Read the quote.";

/** "Check this": says why on hover and focus, and in full when pressed. */
export function CheckBadge({ item, onConfirm }: { item: ReviewItem; onConfirm: () => void }) {
  if (!item.check) return null;
  return (
    <Popover
      label={`Why check: ${item.text}`}
      hint={
        <>
          {item.check.why} <span className="mt-1 block">{CHECK_LIMIT}</span>
        </>
      }
      trigger={
        <button
          type="button"
          aria-label={`Check this: ${item.text}`}
          className="inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full border border-accent px-2 text-12 font-medium text-accent hover:bg-accent-tint"
        >
          <ScanSearch size={12} aria-hidden /> Check this
        </button>
      }
    >
      <p className="text-14 font-medium">Worth a second look</p>
      <p className="mt-1">{item.check.why}</p>
      <p className="mt-2 text-muted">The AI and a set of fixed rules read the text separately. This flag means they don’t fully agree, or the label doesn’t fit the words. The label has not been changed. {CHECK_LIMIT}</p>
      <div className="mt-3">
        <PopoverClose asChild>
          <Button size="sm" onClick={onConfirm}>
            <CheckIcon size={14} aria-hidden /> The label is right
          </Button>
        </PopoverClose>
      </div>
      <p className="mt-2 text-12 text-muted">If it is wrong, change the label on the point.</p>
    </Popover>
  );
}
