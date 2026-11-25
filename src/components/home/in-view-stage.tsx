"use client";

import { useEffect, useRef, type ReactNode } from "react";

type InViewStageProps = { children: ReactNode; className?: string };

/**
 * Marks a block for a one-time entrance (redesign 2026-11-25): `data-stage="waiting"` once it is
 * known to be below the fold, then `data-stage="shown"` when a quarter of it comes on screen. The
 * CSS that animates it keys off those values only, so without JavaScript, with reduced motion,
 * or when the block is already on screen at load, nothing is hidden and nothing moves. The state
 * lives in a data attribute, so nothing re-renders.
 */
export function InViewStage({ children, className }: InViewStageProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = ref.current;
    if (!stage) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (stage.getBoundingClientRect().top < window.innerHeight * 0.85) return;
    stage.dataset.stage = "waiting";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        stage.dataset.stage = "shown";
        observer.disconnect();
      },
      { threshold: 0.25 },
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
