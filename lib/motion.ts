"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Motion shows what just changed. The numbers match the tokens in app/globals.css; everything that
 * animates from JavaScript goes through here, so "reduce motion" switches all of it off in one place.
 */
export const DUR = { fast: 120, base: 220, slow: 420, hero: 350, spring: 380 } as const;
export const EASE_OUT = "cubic-bezier(.2,.8,.2,1)";
/** A spring of stiffness 400 and damping 34, sampled: quick, and no bounce anyone can see. */
const SPRING = "linear(0, 0.086, 0.263, 0.454, 0.622, 0.755, 0.851, 0.917, 0.959, 0.984, 0.997, 1.004, 1.006, 1.006, 1.005, 1.004, 1)";
export const spring = () => (typeof CSS !== "undefined" && CSS.supports("transition-timing-function", SPRING) ? SPRING : EASE_OUT);

export const MOTION_KEY = "br-motion";
const QUERY = "(prefers-reduced-motion: reduce)";

/** The device's setting, or the app's own switch. */
export const reducedMotion = () => document.documentElement.dataset.motion === "reduce" || window.matchMedia(QUERY).matches;
export const scrollBehavior = (): ScrollBehavior => (reducedMotion() ? "auto" : "smooth");

export function setReduceMotion(on: boolean) {
  if (on) document.documentElement.dataset.motion = "reduce";
  else delete document.documentElement.dataset.motion;
  try {
    if (on) localStorage.setItem(MOTION_KEY, "reduce");
    else localStorage.removeItem(MOTION_KEY);
  } catch {
    /* private mode: the choice just won't be remembered */
  }
}

function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", cb);
  return () => {
    obs.disconnect();
    m.removeEventListener("change", cb);
  };
}

/** For the switch: is motion reduced, and is that the device's doing? */
export function useReducedMotion(): { reduced: boolean; byDevice: boolean } {
  const reduced = useSyncExternalStore(subscribe, reducedMotion, () => false);
  const byDevice = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
  return { reduced, byDevice };
}

/** Play keyframes on an element, unless motion is reduced. Ends in the element's own style. */
export function play(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions = {}): Animation | null {
  if (reducedMotion() || !el.animate) return null;
  return el.animate(frames, { duration: DUR.base, easing: EASE_OUT, ...options });
}

const seen = new Map<string, WeakSet<object>>();
const isNew = (where: string, it: object | null | undefined) => Boolean(it) && !seen.get(where)?.has(it!);
/** True while a part of the page (`where`) shows this object for the first time. */
export function useFirst(it: object | null | undefined, where: string): boolean {
  const [now, setNow] = useState(() => ({ it, first: isNew(where, it) }));
  if (now.it !== it) setNow({ it, first: isNew(where, it) });
  useEffect(() => {
    if (!it) return;
    if (!seen.has(where)) seen.set(where, new WeakSet());
    seen.get(where)!.add(it);
  }, [it, where]);
  return now.first;
}

/**
 * For a list of tabs or options: the mark of the chosen one slides over from the one before it.
 * Each option holds its own mark ([data-mark]) and shows it when chosen, so there is nothing to measure
 * until something changes. Use as a ref.
 */
export function slideMark(list: HTMLElement | null) {
  if (!list) return;
  const chosen = (s: string | null | undefined) => s === "active" || s === "checked";
  const obs = new MutationObserver((changes) => {
    let from: Element | null = null;
    let to: Element | null = null;
    for (const { target, oldValue } of changes) {
      if (chosen((target as HTMLElement).dataset.state)) to = (target as HTMLElement).querySelector("[data-mark]");
      else if (chosen(oldValue)) from = (target as HTMLElement).querySelector("[data-mark]");
    }
    if (!from || !to) return;
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    if (a.width && b.width) play(to, [{ transformOrigin: "0 0", transform: `translateX(${a.left - b.left}px) scaleX(${a.width / b.width})` }, { transformOrigin: "0 0", transform: "none" }], { duration: DUR.spring, easing: spring() });
  });
  obs.observe(list, { subtree: true, attributes: true, attributeFilter: ["data-state"], attributeOldValue: true });
  return () => obs.disconnect();
}

/** Crossfade the whole page over a change of theme, where the browser can. */
export function crossfade(change: () => void) {
  if (reducedMotion() || !document.startViewTransition) return change();
  document.startViewTransition(change);
}

/** One soft ring around an element, in the colour of its label. Drawn over it, so nothing moves. */
export function pulse(el: HTMLElement) {
  if (reducedMotion()) return;
  const box = el.closest<HTMLElement>("[data-pulse-box]");
  if (!box) return;
  const b = box.getBoundingClientRect();
  const colour = getComputedStyle(el).getPropertyValue("--edge") || "var(--accent)";
  for (const r of el.getClientRects()) {
    const ring = document.createElement("span");
    ring.setAttribute("aria-hidden", "true");
    Object.assign(ring.style, {
      position: "absolute", pointerEvents: "none", zIndex: "6", borderRadius: "6px", border: `2px solid ${colour}`, opacity: "0",
      left: `${r.left - b.left - box.clientLeft + box.scrollLeft}px`, top: `${r.top - b.top - box.clientTop + box.scrollTop}px`, width: `${r.width}px`, height: `${r.height}px`,
    });
    box.append(ring);
    const grow = (px: number) => `scale(${1 + px / r.width}, ${1 + px / r.height})`;
    const a = play(ring, [{ opacity: 0, transform: "none" }, { opacity: 0.9, transform: grow(2), offset: 0.4 }, { opacity: 0, transform: grow(6) }], { duration: 300 });
    if (a) void a.finished.finally(() => ring.remove()).catch(() => {});
    else ring.remove();
  }
}
