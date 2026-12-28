"use client";

import { ArrowUpRight, Keyboard, Menu as MenuIcon, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { GITHUB_URL } from "@/lib/links";
import { crossfade, setReduceMotion, useReducedMotion } from "@/lib/motion";
import { aiStatus, type HealthState } from "@/lib/use-health";
import { Button, IconButton } from "./ui/button";
import { Menu, MenuItem } from "./ui/menu";
import { StatusDot } from "./StatusDot";

type Theme = "light" | "dark";

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

interface Props {
  health: HealthState;
  onShowShortcuts: () => void;
  onShowHowItWorks: () => void;
  onShowPlans: () => void;
}

export function Header({ health, onShowShortcuts, onShowHowItWorks, onShowPlans }: Props) {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => "light");
  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    crossfade(() => void (document.documentElement.dataset.theme = next));
    try {
      localStorage.setItem("br-theme", next);
    } catch {
      /* private mode: theme just won't persist */
    }
  };
  const status = aiStatus(health);
  const { reduced, byDevice } = useReducedMotion();

  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-canvas">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-1 px-4 md:px-6">
        <span className="mr-1 flex items-center gap-2 text-16 sm:mr-4 font-semibold tracking-tight">
          <Logo />
          BriefReady
        </span>
        <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
          <Button variant="ghost" size="sm" onClick={onShowHowItWorks}>
            How it works
          </Button>
          <Button variant="ghost" size="sm" onClick={onShowPlans}>
            Plans
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer">
              GitHub <ArrowUpRight size={14} aria-hidden />
            </a>
          </Button>
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <span className="mr-2 flex items-center gap-2 text-13 text-muted" title={status.text}>
            <StatusDot tone={status.tone} />
            <span className="max-[359px]:sr-only">{status.short}</span>
          </span>
          <span className="hidden md:block">
            <IconButton label="Keyboard shortcuts" hint="Keyboard shortcuts (?)" onClick={onShowShortcuts}>
              <Keyboard size={16} aria-hidden />
            </IconButton>
          </span>
          <IconButton label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} onClick={toggle}>
            {theme === "dark" ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
          </IconButton>
          <span className="sm:hidden">
            <Menu
              trigger={
                <Button variant="ghost" size="icon" aria-label="Menu">
                  <MenuIcon size={16} aria-hidden />
                </Button>
              }
            >
              <MenuItem onSelect={onShowHowItWorks}>How it works</MenuItem>
              <MenuItem onSelect={onShowPlans}>Plans</MenuItem>
              <MenuItem asChild>
                <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                  GitHub <ArrowUpRight size={14} aria-hidden />
                </a>
              </MenuItem>
              {!byDevice && <MenuItem onSelect={() => setReduceMotion(!reduced)}>{reduced ? "Turn motion back on" : "Reduce motion"}</MenuItem>}
            </Menu>
          </span>
        </div>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-accent" />
      <g className="stroke-accent-fg" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 10h16M8 16h7" strokeWidth="2.6" opacity=".6" />
        <path d="m13 21.5 3.6 3.6L24.5 17" strokeWidth="3" />
      </g>
    </svg>
  );
}
