import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ArchWindowPan } from "./arch-window-pan";

type ArchWindowProps = {
  /** The photo, or photos stacked on top of each other (the home page's occasion index). */
  children: ReactNode;
  /** Placement and width of the window in its grid. */
  className?: string;
  /** Hide the window from assistive technology when its photos only repeat what is beside it. */
  decorative?: boolean;
};

/**
 * The arched window (redesign 2026-11-25; one component since 2026-12-04): a 4:5 frame rounded at
 * the top, a thin arch traced just outside it, a soft shade round the opening so the photo sits
 * behind it, and a sill below. The home page's occasion index and the Contact page's opening both
 * use it, so the two look and move the same: the photo pans a little as the pointer moves over
 * the section (`ArchWindowPan`). The CSS is in globals.css under "arch window".
 */
export function ArchWindow({ children, className, decorative = false }: ArchWindowProps) {
  return (
    <div aria-hidden={decorative || undefined} className={cn("relative", className)}>
      <div className="relative mx-3 aspect-[4/5]">
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 100 125"
          preserveAspectRatio="none"
          className="absolute -inset-3 size-[calc(100%+1.5rem)] overflow-visible text-primary/35"
        >
          <path
            d="M1 124V50A49 49 0 0 1 99 50V124"
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="absolute inset-0 isolate overflow-hidden rounded-t-full rounded-b-sm bg-muted">
          <ArchWindowPan className="arch-window-pan absolute inset-0">{children}</ArchWindowPan>
          <span
            aria-hidden="true"
            className="arch-window-reveal pointer-events-none absolute inset-0 rounded-t-full rounded-b-sm"
          />
        </div>
        <span aria-hidden="true" className="absolute inset-x-[-1.25rem] -bottom-4 h-2 rounded-full bg-border" />
      </div>
    </div>
  );
}
