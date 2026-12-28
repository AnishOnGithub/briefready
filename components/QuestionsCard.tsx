import { CircleCheck, Mail } from "lucide-react";
import { PRIORITY_NAMES } from "@/lib/categories";
import type { ClientQuestion } from "@/lib/types";
import { Button } from "./ui/button";
import { CopyButton } from "./ui/copy-button";

/** How many questions show before "See all". */
const TOP = 3;

export const PRIORITY_TONE = { 1: "text-missing", 2: "text-unclear", 3: "text-muted" } as const;

interface Props {
  questions: ClientQuestion[];
  /** Copies the same message as the Questions tab, in the tone chosen there. */
  onCopy: () => Promise<boolean>;
  onSeeAll: () => void;
  onOpenBrief: () => void;
}

/** What to do next, next to the review: the first questions, ready to send. */
export function QuestionsCard({ questions, onCopy, onSeeAll, onOpenBrief }: Props) {
  const n = questions.length;
  return (
    <section aria-labelledby="send-title" className="no-print shrink-0 rounded-card border border-line bg-surface p-4">
      <h2 id="send-title" className="text-14 font-semibold">
        Questions to send
      </h2>
      {n === 0 ? (
        <p className="mt-1 flex items-center gap-1.5 text-13 text-muted">
          <CircleCheck size={14} aria-hidden className="shrink-0 text-confirmed" /> No open questions: every point is confirmed.
        </p>
      ) : (
        <ol className="mt-2 space-y-2">
          {questions.slice(0, TOP).map((q) => (
            <li key={q.id} className="text-13">
              <span className={`block font-mono text-12 font-medium ${PRIORITY_TONE[q.priority]}`}>
                P{q.priority} · {PRIORITY_NAMES[q.priority]}
              </span>
              {q.text}
            </li>
          ))}
        </ol>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2">
        {n > 0 && (
          <>
            <CopyButton variant="primary" icon={<Mail size={14} aria-hidden />} label="Copy as message" onCopy={onCopy} className="mr-1" />
            <Button variant="ghost" size="sm" onClick={onSeeAll}>
              {n === 1 ? "See the question" : `See all ${n} questions`}
            </Button>
          </>
        )}
        <Button variant="ghost" size="sm" onClick={onOpenBrief} className={n === 0 ? "-ml-2.5" : ""}>
          Open draft brief
        </Button>
      </div>
    </section>
  );
}
