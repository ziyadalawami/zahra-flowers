"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, type MouseEvent, type SyntheticEvent } from "react";
import { cn } from "@/lib/utils";
import { SearchBox } from "./search-box";

const INPUT_ID = "header-search-panel";
/** How long the row takes to roll back up (globals.css, "Phone search row"). */
const CLOSE_MS = 150;

/**
 * Search on phones (specs/005-shop-discovery FR-010, research R8): a search icon that opens a
 * full-width search row under the header in one tap. It is a native `<details>`, so it opens
 * without JavaScript; with JavaScript, opening it also focuses the field. From a pointer the row
 * unrolls from the header's edge and rolls back up before it closes (`data-closing`), so the way
 * out plays in every browser; from the keyboard it opens and closes at once.
 */
export function HeaderSearchToggle({ className }: { className?: string }) {
  const t = useTranslations("search");
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  // Closing from a pointer: roll the row up first, then close the details.
  function handleSummaryClick(event: MouseEvent<HTMLElement>) {
    const details = detailsRef.current;
    if (!details?.open || details.hasAttribute("data-instant")) return;
    event.preventDefault();
    window.clearTimeout(closeTimer.current);
    if (details.hasAttribute("data-closing")) {
      // A second press while it rolls up opens it again.
      details.removeAttribute("data-closing");
      return;
    }
    details.setAttribute("data-closing", "");
    closeTimer.current = window.setTimeout(() => {
      details.removeAttribute("data-closing");
      details.open = false;
    }, CLOSE_MS);
  }

  function handleToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    if (event.currentTarget.open) {
      // One frame later: while the row's closing transition is set up (globals.css, "Phone search
      // row"), Chrome refuses focus inside it during the toggle event itself.
      requestAnimationFrame(() => document.getElementById(INPUT_ID)?.focus());
    }
  }

  return (
    <details ref={detailsRef} data-slot="search-toggle" onToggle={handleToggle} className={cn("group", className)}>
      <summary
        aria-label={t("open")}
        // From the keyboard the row opens and closes at once, like every header menu; a pointer
        // gets the unroll (globals.css, "Phone search row").
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") detailsRef.current?.setAttribute("data-instant", "");
        }}
        onPointerDown={() => detailsRef.current?.removeAttribute("data-instant")}
        onClick={handleSummaryClick}
        className="press-icon inline-flex size-11 cursor-pointer list-none items-center justify-center rounded-sm text-foreground transition-colors duration-150 hover:text-primary [&::-webkit-details-marker]:hidden"
      >
        <span data-slot="icon-swap" aria-hidden="true" className="relative block size-6">
          <SearchIcon strokeWidth={1.25} className="size-6" />
          <XIcon strokeWidth={1.25} className="size-6" />
        </span>
      </summary>
      <div data-slot="search-panel" className="absolute inset-x-0 top-full border-b border-border/70 bg-background px-4 py-3 shadow-sm">
        <SearchBox variant="panel" inputId={INPUT_ID} />
      </div>
    </details>
  );
}
