"use client";

import { useRef, type ReactNode } from "react";

type OccasionIndexProps = { children: ReactNode; className?: string };

/**
 * The live part of the home page's occasion index (redesign 2026-11-25): pointing at or focusing
 * an occasion's row marks it, and its photo in the arched frame, with `data-current`, so the
 * frame shows the occasion under the pointer and keeps it when the pointer leaves. The markup is
 * rendered on the server with the first occasion marked, so without JavaScript the frame simply
 * shows the first photo. The state lives in data attributes, so nothing re-renders.
 * The window's pan is the shared `ArchWindow`'s own.
 */
export function OccasionIndex({ children, className }: OccasionIndexProps) {
  const ref = useRef<HTMLDivElement>(null);


  function show(target: EventTarget) {
    const root = ref.current;
    if (!root || !(target instanceof Element)) return;
    const row = target.closest<HTMLElement>("[data-occasion-row]");
    const index = row?.dataset.occasionRow;
    if (index === undefined) return;
    for (const element of root.querySelectorAll<HTMLElement>("[data-occasion-row], [data-occasion-photo]")) {
      const own = element.dataset.occasionRow ?? element.dataset.occasionPhoto;
      if (own === index) element.dataset.current = "";
      else delete element.dataset.current;
    }
  }

  return (
    <div
      ref={ref}
      className={className}
      onPointerOver={(event) => show(event.target)}
      onFocus={(event) => show(event.target)}
    >
      {children}
    </div>
  );
}
