"use client";

import { Moon, Sun, Keyboard } from "lucide-react";
import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

export function Header({ onShowShortcuts }: { onShowShortcuts: () => void }) {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => "light");

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("br-theme", next);
    } catch {
      /* private mode: theme just won't persist */
    }
  };

  return (
    <header className="no-print border-b border-rule">
      <div className="mx-auto flex max-w-[1440px] items-baseline gap-4 px-5 py-4 md:px-8">
        <h1 className="font-serif text-[1.6rem] font-semibold leading-none tracking-tight">
          Brief<span className="italic font-normal">Ready</span>
        </h1>
        <p className="hidden text-sm text-ink-2 sm:block">
          Marks what a client&rsquo;s request confirms, leaves vague, and leaves out, before you quote.
        </p>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={onShowShortcuts}
            className="rounded p-2 text-ink-2 hover:bg-paper-2 hover:text-ink"
            aria-label="Keyboard shortcuts (press ?)"
            title="Keyboard shortcuts (?)"
          >
            <Keyboard size={18} aria-hidden />
          </button>
          <button
            type="button"
            onClick={toggle}
            className="rounded p-2 text-ink-2 hover:bg-paper-2 hover:text-ink"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          >
            {theme === "dark" ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
          </button>
        </div>
      </div>
    </header>
  );
}
