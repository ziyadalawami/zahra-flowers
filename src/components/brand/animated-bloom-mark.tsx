"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  BLOOM_CLOSE_MS,
  BLOOM_OPEN_MS,
  BLOOM_REST,
  bloomFrame,
  easeBloom,
} from "@/lib/brand/bloom-geometry";
import { BloomShape, maskIdBase } from "./bloom-shape";

const HOVER_QUERY = "(hover: hover) and (pointer: fine)";
const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * The header logo's flower (logo round 2026-12-03): a bud at rest that opens while the pointer is
 * on the logo link and closes again when it leaves. The petals are redrawn each frame, so it is a
 * small script rather than CSS; it runs only while the flower moves, and a new hover picks up from
 * wherever the flower is (no restart). Only with a fine pointer that can hover; with reduced motion
 * the bud stays still.
 */
export function AnimatedBloomMark({ className }: { className?: string }) {
  const idBase = maskIdBase(useId());
  const [progress, setProgress] = useState(BLOOM_REST);
  const svgHolder = useRef<HTMLSpanElement>(null);
  const current = useRef(BLOOM_REST);

  useEffect(() => {
    const link = svgHolder.current?.closest("a");
    if (!link) return;
    const hover = window.matchMedia(HOVER_QUERY);
    const reduced = window.matchMedia(REDUCED_QUERY);
    let frame = 0;

    const moveTo = (target: number) => {
      cancelAnimationFrame(frame);
      if (!hover.matches || reduced.matches) return;
      const from = current.current;
      const distance = Math.abs(target - from) / (1 - BLOOM_REST);
      const duration = (target > from ? BLOOM_OPEN_MS : BLOOM_CLOSE_MS) * Math.max(0.35, distance);
      const start = performance.now();
      const step = (now: number) => {
        const amount = easeBloom((now - start) / duration);
        current.current = from + (target - from) * amount;
        setProgress(current.current);
        if (amount < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    const open = () => moveTo(1);
    const close = () => moveTo(BLOOM_REST);

    link.addEventListener("pointerenter", open);
    link.addEventListener("pointerleave", close);
    return () => {
      cancelAnimationFrame(frame);
      link.removeEventListener("pointerenter", open);
      link.removeEventListener("pointerleave", close);
    };
  }, []);

  return (
    <span ref={svgHolder} className="contents">
      <BloomShape frame={bloomFrame(progress)} idBase={idBase} className={className} />
    </span>
  );
}
