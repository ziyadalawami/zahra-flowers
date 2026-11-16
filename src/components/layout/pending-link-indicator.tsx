"use client";

import { useLinkStatus } from "next/link";
import { cn } from "@/lib/utils";

type PendingLinkIndicatorProps = { className?: string };

/**
 * A thin animated bar under a link while the page it opens is loading (specs/005-shop-discovery
 * research R18, constitution III). Must be rendered inside a `Link`. The bar fades in after a
 * 100 ms delay, so fast navigations don't flicker; it moves along the inline axis, so it runs
 * right to left in Arabic.
 */
export function PendingLinkIndicator({ className }: PendingLinkIndicatorProps) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      data-slot="pending-link-indicator"
      data-pending={pending || undefined}
      className={cn(
        "pointer-events-none absolute inset-x-1 bottom-1 h-0.5 overflow-hidden rounded-full opacity-0 transition-opacity duration-150",
        pending && "opacity-100 delay-100",
        className,
      )}
    >
      <span className="block h-full w-1/3 animate-[shop-progress_1.1s_ease-in-out_infinite] rounded-full bg-current motion-reduce:w-full motion-reduce:animate-none" />
    </span>
  );
}
