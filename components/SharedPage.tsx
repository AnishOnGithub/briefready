"use client";

import { FileQuestion } from "lucide-react";
import { useEffect, useState } from "react";
import { copyText } from "@/lib/clipboard";
import { answersText, decodeShared, type SharedBrief } from "@/lib/share";
import { BriefView } from "./BriefView";
import { Toast, useToast } from "./Toast";
import { EmptyState, Skeleton } from "./ui/bits";
import { CopyButton } from "./ui/copy-button";
import { Textarea } from "./ui/field";

/** What a client sees: the brief, and the open questions to answer. Nothing typed here is saved or sent. */
export function SharedPage() {
  const [shared, setShared] = useState<SharedBrief | null | "loading">("loading");
  const [answers, setAnswers] = useState<string[]>([]);
  const { toast, show, close } = useToast();

  useEffect(() => {
    const read = async () => {
      setShared(await decodeShared(location.hash));
      setAnswers([]);
    };
    void read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const text = shared && shared !== "loading" ? answersText(shared.questions, answers) : "";
  // The answers exist only on this page: closing it by accident asks first.
  useEffect(() => {
    if (!text) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [text]);

  return (
    <>
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 md:py-12">
        {shared === "loading" && (
          <div className="space-y-4" aria-label="Opening the brief" role="status">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}
        {shared === null && (
          <EmptyState icon={<FileQuestion size={16} aria-hidden />} title="This link doesn’t hold a brief">
            It may have been cut on the way. Ask the person who sent it to copy it again, or to send the brief as text.
          </EmptyState>
        )}
        {shared && shared !== "loading" && (
          <div className="space-y-6">
            <header>
              <h1 className="text-20 font-semibold">Project brief{shared.to ? ` for ${shared.to}` : ""}</h1>
              <p className="mt-1 text-14 text-muted">{shared.by ? `Sent by ${shared.by}. ` : ""}A read-only draft. Please check it, and answer what is still open.</p>
            </header>
            <section aria-label="Brief" className="rounded-card border border-line bg-surface p-5">
              <BriefView brief={shared.brief} />
            </section>

            {shared.questions.length > 0 && (
              <section aria-labelledby="open-questions" className="no-print rounded-card border border-line bg-surface p-5">
                <h2 id="open-questions" className="text-16 font-semibold">
                  Open questions
                </h2>
                <p className="mt-1 text-13 text-muted">Answer those you can, copy them, and send them back by email or chat. Nothing you type is saved or sent from this page.</p>
                <ol className="mt-4 space-y-4">
                  {shared.questions.map((q, i) => (
                    <li key={i}>
                      <label className="block text-14 font-medium">
                        {i + 1}. {q}
                        <Textarea rows={2} maxLength={600} className="mt-1.5 font-normal" value={answers[i] ?? ""} onChange={(e) => setAnswers(shared.questions.map((_, k) => (k === i ? e.target.value : (answers[k] ?? ""))))} />
                      </label>
                    </li>
                  ))}
                </ol>
                <CopyButton
                  className="mt-4"
                  variant="primary"
                  label="Copy my answers"
                  disabled={!text}
                  onCopy={async () => {
                    const ok = await copyText(text);
                    show(ok ? "Answers copied. Paste them in your reply" : "Copy failed: please select and copy manually");
                    return ok;
                  }}
                />
              </section>
            )}

            {shared.original && (
              <section aria-labelledby="original" className="rounded-card border border-line bg-surface p-5">
                <h2 id="original" className="text-16 font-semibold">
                  Original request
                </h2>
                <p className="mt-3 whitespace-pre-wrap break-words font-serif text-16">{shared.original.text}</p>
                {shared.original.quotes.length > 0 && (
                  <>
                    <h3 className="mt-5 text-14 font-semibold">Where each point comes from</h3>
                    <ul className="mt-2 space-y-1.5 text-13">
                      {shared.original.quotes.map(([point, quote], i) => (
                        <li key={i}>
                          {point}: <q className="font-serif text-14">{quote}</q>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            )}
          </div>
        )}
      </main>
      <footer className="border-t border-line">
        <p className="mx-auto max-w-3xl px-4 py-4 text-13 text-muted">Everything on this page came inside the link. It is a draft made with BriefReady, which stores nothing and has not checked who sent it.</p>
      </footer>
      <Toast toast={toast} onClose={close} />
    </>
  );
}
