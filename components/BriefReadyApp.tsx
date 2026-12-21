"use client";

import { useCallback, useEffect, useState } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { RequestInput } from "./RequestInput";
import { SampleChips } from "./SampleChips";

export function BriefReadyApp() {
  const [text, setText] = useState("");
  const [redact, setRedact] = useState(false);
  const [, setShortcutsOpen] = useState(false);

  const analyse = useCallback(() => {
    /* wired up in phase 3 */
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        analyse();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [analyse]);

  return (
    <>
      <Header onShowShortcuts={() => setShortcutsOpen(true)} />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-8 md:px-8">
        <div className="mx-auto max-w-3xl">
          <h2 className="mb-5 font-serif text-3xl leading-tight md:text-[2.4rem]">
            Paste the client&rsquo;s request. <span className="italic text-ink-2">We&rsquo;ll mark it up.</span>
          </h2>
          <RequestInput
            value={text}
            onChange={setText}
            onAnalyse={analyse}
            busy={false}
            redact={redact}
            onRedactChange={setRedact}
          />
          <div className="mt-6 border-t border-rule pt-4">
            <SampleChips onPick={(s) => setText(s.text)} />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
