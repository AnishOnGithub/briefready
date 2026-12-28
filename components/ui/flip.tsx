"use client";

import { Component, createRef, type ReactNode } from "react";
import { DUR, play, reducedMotion, spring } from "@/lib/motion";

/**
 * Layout moves, from the positions before a change to the ones after it, with `transform` only.
 *
 * Inside <Flip>, mark an element with
 *   data-flip="key"        it moves when its place changes. The key names the thing, not the element,
 *                          so a card that React rebuilds in another group still travels there.
 *   data-flip-stretch      its height changes too (the frame behind a list); "inside" when a moving
 *                          element already carries it along
 *   data-flip-card         it fades in when it is new, and out when it goes
 *   data-flip-tint="…"     a colour that fades out when the value changes
 */
interface Place {
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
  tint?: string;
}
type Places = Map<string, Place>;

interface Props {
  /** Animate the renders in which this is different, and no others. */
  trigger: unknown;
  children: ReactNode;
  className?: string;
  /** Start from where things were when the previous <Flip> of this name left the page. */
  resume?: string;
}

const left = new Map<string, Places>();
const FLIP = "flip";

export class Flip extends Component<Props> {
  private root = createRef<HTMLDivElement>();

  private measure(): Places {
    const places: Places = new Map();
    const root = this.root.current;
    if (!root) return places;
    const o = root.getBoundingClientRect();
    for (const el of root.querySelectorAll<HTMLElement>("[data-flip]")) {
      const r = el.getBoundingClientRect();
      if (r.width) places.set(el.dataset.flip!, { el, x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height, tint: el.dataset.flipTint });
    }
    return places;
  }

  componentDidMount() {
    const { resume } = this.props;
    const before = resume && left.get(resume);
    if (before) this.move(before);
    if (resume) left.delete(resume);
  }

  componentWillUnmount() {
    if (this.props.resume && !reducedMotion()) left.set(this.props.resume, this.measure());
  }

  getSnapshotBeforeUpdate(prev: Props): Places | null {
    return prev.trigger !== this.props.trigger && !reducedMotion() ? this.measure() : null;
  }

  componentDidUpdate(_: Props, __: unknown, before: Places | null) {
    if (before) this.move(before);
  }

  private move(before: Places) {
    const root = this.root.current;
    if (!root || reducedMotion()) return;
    // Moves still running were measured where they were; from here on the final places count.
    for (const a of root.getAnimations({ subtree: true })) if (a.id === FLIP) a.cancel();
    const after = this.measure();
    const top = -root.getBoundingClientRect().top;
    const seen = (p: Place) => p.y + p.h > top - 200 && p.y < top + window.innerHeight + 200;
    const move = { id: FLIP, duration: DUR.spring, easing: spring() };

    for (const [key, now] of after) {
      const was = before.get(key);
      const card = "flipCard" in now.el.dataset;
      if (!was) {
        if (card && before.size && seen(now)) play(now.el, [{ opacity: 0, transform: "scale(0.98)" }, {}], { id: FLIP, duration: DUR.base, delay: 60, fill: "backwards" });
        continue;
      }
      const carried = now.el.dataset.flipStretch === "inside";
      const dx = carried ? 0 : was.x - now.x;
      const dy = carried ? 0 : was.y - now.y;
      const sy = "flipStretch" in now.el.dataset && now.h ? was.h / now.h : 1;
      const travels = card && was.tint !== now.tint;
      if ((Math.abs(dx) + Math.abs(dy) > 1 || Math.abs(sy - 1) > 0.005) && (seen(was) || seen(now)))
        // A card that changes group passes over the others.
        play(now.el, [{ transform: `translate(${dx}px, ${dy}px) scaleY(${sy})`, transformOrigin: "0 0", zIndex: travels ? 5 : "auto" }, { transform: "none", transformOrigin: "0 0", zIndex: travels ? 5 : "auto" }], move);
      if (travels && was.tint) play(now.el, [{ backgroundColor: was.tint }, {}], { id: FLIP, duration: DUR.slow });
    }

    // What is gone fades where it was, as a picture that nothing can reach.
    for (const [key, was] of before) {
      if (after.has(key) || !("flipCard" in was.el.dataset) || !seen(was)) continue;
      const ghost = was.el.cloneNode(true) as HTMLElement;
      for (const el of [ghost, ...ghost.querySelectorAll("[id]")]) el.removeAttribute("id");
      ghost.removeAttribute("data-flip");
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      Object.assign(ghost.style, { position: "absolute", left: `${was.x}px`, top: `${was.y}px`, width: `${was.w}px`, height: `${was.h}px`, margin: "0", listStyle: "none", transformOrigin: "0 0" });
      root.append(ghost);
      const a = play(ghost, [{}, { opacity: 0, transform: "scaleY(0.6)" }], { duration: DUR.base });
      if (a) a.finished.finally(() => ghost.remove()).catch(() => {});
      else ghost.remove();
    }
  }

  render() {
    return (
      <div ref={this.root} className={`relative ${this.props.className ?? ""}`}>
        {this.props.children}
      </div>
    );
  }
}

/** One small thing turning into another in the same spot: a button into its field, or into its chip. */
export class Morph extends Component<{ id: string; children: ReactNode }> {
  private root = createRef<HTMLSpanElement>();

  getSnapshotBeforeUpdate(prev: { id: string }) {
    return prev.id !== this.props.id && !reducedMotion() ? (this.root.current?.firstElementChild?.getBoundingClientRect() ?? null) : null;
  }

  componentDidUpdate(_: unknown, __: unknown, was: DOMRect | null) {
    const el = this.root.current?.firstElementChild;
    if (!was?.width || !el) return;
    const now = el.getBoundingClientRect();
    if (!now.width) return;
    play(el, [{ opacity: 0.3, transformOrigin: "0 0", transform: `translate(${was.left - now.left}px, ${was.top - now.top}px) scale(${was.width / now.width}, ${was.height / now.height})` }, { transformOrigin: "0 0", transform: "none" }], { duration: DUR.base, easing: spring() });
  }

  render() {
    return (
      <span ref={this.root} className="contents">
        {this.props.children}
      </span>
    );
  }
}
