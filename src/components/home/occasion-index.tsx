"use client";

import { useEffect, useRef, type ReactNode } from "react";

type OccasionIndexProps = { children: ReactNode; className?: string };

/**
 * The live part of the home page's occasion index (redesign 2026-11-25): pointing at or focusing
 * an occasion's row marks it, and its photo in the arched frame, with `data-current`, so the
 * frame shows the occasion under the pointer and keeps it when the pointer leaves. The markup is
 * rendered on the server with the first occasion marked, so without JavaScript the frame simply
 * shows the first photo. The state lives in data attributes, so nothing re-renders.
 *
 * Moving the pointer anywhere over the section pans the photo a little the opposite way (at most
 * 14 px by 10 px), as when you move your head in front of a window. The pan is set on the photos
 * themselves, not as a variable on the section, so each move restyles only them (animation review
 * 2026-12-01). Pointers that can't hover and reduced motion leave the photo still.
 */
export function OccasionIndex({ children, className }: OccasionIndexProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const photos = root.querySelectorAll<HTMLElement>("[data-occasion-photo]");
    let frame = 0;
    let x = 0;
    let y = 0;
    const apply = () => {
      frame = 0;
      const pan = `${(x * -14).toFixed(1)}px ${(y * -10).toFixed(1)}px`;
      for (const photo of photos) photo.style.translate = pan;
    };
    const move = (event: PointerEvent) => {
      const box = root.getBoundingClientRect();
      x = ((event.clientX - box.left) / box.width - 0.5) * 2;
      y = ((event.clientY - box.top) / box.height - 0.5) * 2;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const leave = () => {
      x = 0;
      y = 0;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
    };
  }, []);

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
