"use client";

import { useEffect, useRef } from "react";
import { DUR, play, spring } from "@/lib/motion";

const PAD = 6;

/** Dims the page around one element, and glides to the next. Follows it while the page scrolls; never in the way of a click. */
export function Spotlight({ target }: { target: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(false);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const from = shown.current ? box.getBoundingClientRect() : null;
    const place = () => {
      const r = document.querySelector(target)?.getBoundingClientRect();
      const there = Boolean(r?.width);
      box.style.visibility = there ? "visible" : "hidden";
      if (r && there) Object.assign(box.style, { left: `${r.left - PAD}px`, top: `${r.top - PAD}px`, width: `${r.width + 2 * PAD}px`, height: `${r.height + 2 * PAD}px` });
      return there;
    };
    const there = place();
    if (there && from?.width) {
      const to = box.getBoundingClientRect();
      play(box, [{ transformOrigin: "0 0", transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transformOrigin: "0 0", transform: "none" }], { duration: DUR.spring, easing: spring() });
    } else if (there) play(box, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base });
    shown.current = there;

    const follow = () => void (shown.current = place());
    const size = new ResizeObserver(follow);
    const el = document.querySelector(target);
    if (el) size.observe(el);
    size.observe(document.body);
    window.addEventListener("scroll", follow, { capture: true, passive: true });
    window.addEventListener("resize", follow);
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", follow, { capture: true });
      window.removeEventListener("resize", follow);
    };
  }, [target]);

  return <div ref={ref} aria-hidden className="no-print pointer-events-none fixed z-20 rounded-card shadow-[0_0_0_200vmax_var(--overlay)]" style={{ visibility: "hidden" }} />;
}
