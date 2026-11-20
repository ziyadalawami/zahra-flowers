"use client";

import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type GalleryRailProps = {
  /** The section heading, laid out beside the arrows. */
  header: ReactNode;
  /** Translated name of the list, for assistive tech. */
  label: string;
  previousLabel: string;
  nextLabel: string;
  /** The `<li>` items. */
  children: ReactNode;
};

const ARROW_CLASSES =
  "inline-flex size-12 items-center justify-center rounded-full border border-foreground/25 text-foreground transition-colors duration-150 hover:border-primary hover:bg-primary hover:text-primary-foreground disabled:pointer-events-none disabled:opacity-30";

/**
 * A horizontal gallery that runs from the content's start edge to the edge of the screen, with
 * scroll snapping (design/references/flowers-images1.PNG). Swiping, the trackpad and the
 * keyboard (Tab through the links) work without JavaScript; the arrows appear once it has
 * loaded and move one screenful at a time, mirrored in RTL.
 */
export function GalleryRail({ header, label, previousLabel, nextLabel, children }: GalleryRailProps) {
  const railRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState<{ atStart: boolean; atEnd: boolean } | null>(null);

  const measure = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    // In RTL, scrollLeft runs from 0 down to negative values.
    const travelled = Math.abs(rail.scrollLeft);
    const room = rail.scrollWidth - rail.clientWidth;
    setEdges({ atStart: travelled < 4, atEnd: travelled > room - 4 });
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    measure();
    rail.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      rail.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const move = (direction: 1 | -1) => {
    const rail = railRef.current;
    if (!rail) return;
    const isRtl = getComputedStyle(rail).direction === "rtl";
    const step = rail.clientWidth * 0.8 * direction * (isRtl ? -1 : 1);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollBy({ left: step, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div>
      <div className="mx-auto flex w-full max-w-6xl items-end justify-between gap-6 px-4 sm:px-6">
        <div className="min-w-0 flex-1">{header}</div>
        {/* Only once JavaScript runs: before that the buttons could not do anything. */}
        {edges ? (
          <div className="hidden shrink-0 gap-3 sm:flex">
            <button
              type="button"
              aria-label={previousLabel}
              aria-controls="gallery-rail"
              disabled={edges.atStart}
              onClick={() => move(-1)}
              className={ARROW_CLASSES}
            >
              <ArrowLeftIcon aria-hidden="true" strokeWidth={1.25} className="size-5 rtl:-scale-x-100" />
            </button>
            <button
              type="button"
              aria-label={nextLabel}
              aria-controls="gallery-rail"
              disabled={edges.atEnd}
              onClick={() => move(1)}
              className={ARROW_CLASSES}
            >
              <ArrowRightIcon aria-hidden="true" strokeWidth={1.25} className="size-5 rtl:-scale-x-100" />
            </button>
          </div>
        ) : null}
      </div>
      <ul
        id="gallery-rail"
        ref={railRef}
        aria-label={label}
        className={cn(
          "scrollbar-none mt-10 flex snap-x snap-mandatory items-start gap-5 overflow-x-auto pb-16 sm:mt-12 sm:gap-8",
          // Start in line with the content above and run to the screen edge.
          "px-4 scroll-px-4 sm:px-6 sm:scroll-px-6 xl:px-[calc((100vw-72rem)/2+1.5rem)] xl:scroll-px-[calc((100vw-72rem)/2+1.5rem)]",
        )}
      >
        {children}
      </ul>
    </div>
  );
}
