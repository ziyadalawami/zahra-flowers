"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** The settle when the pointer leaves: back to rest, slow and smooth (design-motion 2026-11-30). */
const SETTLE = { duration: 700, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };
/** Back to rest when the pointer returns mid-settle; matches the sway's 0.15s lead (globals.css). */
const CATCH_UP = { duration: 150, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };

/**
 * Drives the story steps' hover (globals.css, "studio steps"): while a mouse is over a step, its
 * item carries `data-hover` and the drawing's parts sway. When the pointer leaves, each part eases
 * back to rest from wherever it was, instead of snapping there. Only for a mouse and without
 * reduced motion; touch never sets it off. Without JavaScript the drawings stay still.
 */
export function StepsHover({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const items = Array.from(root.querySelectorAll<HTMLElement>("li"));
    const parts = (item: HTMLElement) => Array.from(item.querySelectorAll<SVGElement>("[data-part]"));

    function enter(event: PointerEvent) {
      if (event.pointerType !== "mouse" || reduced.matches) return;
      const item = event.currentTarget as HTMLElement;
      // A settle still running would hide the sway, but cancelling it alone snaps the part to rest.
      // Instead, ease from where it is to rest within the sway's 0.15s lead (globals.css), so
      // the loop then starts from 0deg without a jump.
      for (const part of parts(item)) {
        const settling = part.getAnimations().filter((animation) => !(animation instanceof CSSAnimation));
        if (settling.length === 0) continue;
        const rotate = getComputedStyle(part).rotate;
        for (const animation of settling) animation.cancel();
        if (rotate === "none" || Number.parseFloat(rotate) === 0) continue;
        part.animate([{ rotate }, { rotate: "0deg" }], CATCH_UP);
      }
      item.setAttribute("data-hover", "");
    }

    function leave(event: PointerEvent) {
      const item = event.currentTarget as HTMLElement;
      if (!item.hasAttribute("data-hover")) return;
      const moving = parts(item).map((part) => [part, getComputedStyle(part).rotate] as const);
      item.removeAttribute("data-hover");
      for (const [part, rotate] of moving) {
        if (rotate === "none" || Number.parseFloat(rotate) === 0) continue;
        part.animate([{ rotate }, { rotate: "0deg" }], SETTLE);
      }
    }

    for (const item of items) {
      item.addEventListener("pointerenter", enter);
      item.addEventListener("pointerleave", leave);
    }
    return () => {
      for (const item of items) {
        item.removeEventListener("pointerenter", enter);
        item.removeEventListener("pointerleave", leave);
      }
    };
  }, []);

  return (
    <div ref={rootRef} className="contents">
      {children}
    </div>
  );
}
