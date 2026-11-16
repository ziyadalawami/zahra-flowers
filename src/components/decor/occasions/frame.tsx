import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type OccasionIllustrationProps = { className?: string };

/**
 * The 160 × 120 canvas shared by the occasion illustrations (specs/005-shop-discovery research
 * R14). Decorative: the occasion's name always appears next to it. Nothing in the drawings
 * depends on reading direction, so they are not mirrored in Arabic.
 */
export function OccasionFrame({ className, children }: OccasionIllustrationProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 160 120"
      className={cn("block h-auto w-full", className)}
    >
      {children}
    </svg>
  );
}
