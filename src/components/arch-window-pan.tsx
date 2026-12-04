"use client";

import { useEffect, useRef, type ReactNode } from "react";

type ArchWindowPanProps = { children: ReactNode; className?: string };

/** How far the photo can pan, as a share of the window's own size: kept under the 4% margin
 * the CSS scale (1.08) leaves on each side, so an edge never shows at any width. */
const PAN_X = 3; // %
const PAN_Y = 1.8; // %
/** The drift's time constant: it covers about 95% of the way in three of these, both while
 * following the pointer and when coming back to the middle. */
const DRIFT_MS = 180;

/**
 * The arched window's pan (animation review 2026-12-01; smoothed 2026-12-04): moving the pointer
 * over the section around the window pans its photo a little the opposite way, as when you move
 * your head in front of a window, and leaving the section lets it drift back to the middle. The
 * photo eases toward the pointer every frame (a damped follow, no bounce) instead of jumping
 * with a CSS transition, so the follow and the return feel the same and it never snaps. The
 * position is capped to the section, so a drag that leaves it can't push the photo further. The
 * pan is set on this one element; its CSS (`.arch-window-pan`) enlarges it. Pointers that can't
 * hover, reduced motion and no JavaScript leave the photo still.
 */
export function ArchWindowPan({ children, className }: ArchWindowPanProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pane = ref.current;
    if (!pane) return;
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const area = pane.closest("section") ?? pane;
    const clamp = (value: number) => Math.min(1, Math.max(-1, value));
    let frame = 0;
    let last = 0;
    let targetX = 0;
    let targetY = 0;
    let x = 0;
    let y = 0;
    const step = (now: number) => {
      const elapsed = last ? Math.min(now - last, 64) : 16;
      last = now;
      const follow = 1 - Math.exp(-elapsed / DRIFT_MS);
      x += (targetX - x) * follow;
      y += (targetY - y) * follow;
      const settled = Math.abs(targetX - x) < 0.002 && Math.abs(targetY - y) < 0.002;
      if (settled) {
        x = targetX;
        y = targetY;
      }
      pane.style.translate = `${(x * -PAN_X).toFixed(3)}% ${(y * -PAN_Y).toFixed(3)}%`;
      if (settled) {
        frame = 0;
        last = 0;
      } else {
        frame = requestAnimationFrame(step);
      }
    };
    const aim = (nextX: number, nextY: number) => {
      targetX = nextX;
      targetY = nextY;
      if (!frame) frame = requestAnimationFrame(step);
    };
    const move = (event: PointerEvent) => {
      const box = area.getBoundingClientRect();
      aim(
        clamp(((event.clientX - box.left) / box.width - 0.5) * 2),
        clamp(((event.clientY - box.top) / box.height - 0.5) * 2),
      );
    };
    const leave = () => aim(0, 0);
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
