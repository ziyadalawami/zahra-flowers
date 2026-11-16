"use client";

import { createContext, useContext, useTransition, type ReactNode, type TransitionStartFunction } from "react";
import { cn } from "@/lib/utils";

type ShopTransition = {
  /** Starts a navigation that changes the shop results; the results show a pending state. */
  startShopTransition: TransitionStartFunction;
  isPending: boolean;
};

const ShopTransitionContext = createContext<ShopTransition | null>(null);

/** For filter controls inside the shop; returns `null` when used outside `ShopResultsShell`. */
export function useShopTransition(): ShopTransition | null {
  return useContext(ShopTransitionContext);
}

type ShopResultsShellProps = {
  /** Controls that start transitions (filters); rendered as they are. */
  controls?: ReactNode;
  /** The server-rendered results. */
  children: ReactNode;
  className?: string;
};

/**
 * Shares one pending state between the shop's filter controls and the server-rendered results
 * (specs/005-shop-discovery research R6, contracts/ui-discovery.md `ShopResultsShell`). While a
 * filter change is loading, the old results stay on screen, dimmed, marked `aria-busy`, with a
 * thin progress bar, instead of disappearing (constitution III).
 */
export function ShopResultsShell({ controls, children, className }: ShopResultsShellProps) {
  const [isPending, startShopTransition] = useTransition();

  return (
    <ShopTransitionContext.Provider value={{ startShopTransition, isPending }}>
      <div className={className}>
        {controls}
        <div
          data-slot="shop-results"
          aria-busy={isPending || undefined}
          className="relative min-w-0 flex-1"
        >
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-0 -top-3 h-0.5 overflow-hidden rounded-full bg-primary/15 opacity-0 transition-opacity duration-200",
              isPending && "opacity-100",
            )}
          >
            <div className="h-full w-1/3 animate-[shop-progress_1.1s_ease-in-out_infinite] rounded-full bg-primary motion-reduce:w-full motion-reduce:animate-none" />
          </div>
          <div
            className={cn(
              "transition-opacity duration-200",
              isPending && "opacity-50 motion-reduce:opacity-60",
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </ShopTransitionContext.Provider>
  );
}
