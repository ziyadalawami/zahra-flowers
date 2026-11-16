"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, type SyntheticEvent } from "react";
import { cn } from "@/lib/utils";
import { SearchBox } from "./search-box";

const INPUT_ID = "header-search-panel";

/**
 * Search on phones (specs/005-shop-discovery FR-010, research R8): a search icon that opens a
 * full-width search row under the header in one tap. It is a native `<details>`, so it opens
 * without JavaScript; with JavaScript, opening it also focuses the field.
 */
export function HeaderSearchToggle({ className }: { className?: string }) {
  const t = useTranslations("search");
  const detailsRef = useRef<HTMLDetailsElement>(null);

  function handleToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    if (event.currentTarget.open) {
      document.getElementById(INPUT_ID)?.focus();
    }
  }

  return (
    <details ref={detailsRef} data-slot="search-toggle" onToggle={handleToggle} className={cn("group", className)}>
      <summary
        aria-label={t("open")}
        className="inline-flex size-11 cursor-pointer list-none items-center justify-center rounded-sm text-foreground transition-colors duration-150 hover:text-primary [&::-webkit-details-marker]:hidden"
      >
        <SearchIcon aria-hidden="true" strokeWidth={1.25} className="size-6 group-open:hidden" />
        <XIcon aria-hidden="true" strokeWidth={1.25} className="hidden size-6 group-open:block" />
      </summary>
      <div className="absolute inset-x-0 top-full border-b border-border/70 bg-background px-4 py-3 shadow-sm">
        <SearchBox variant="panel" inputId={INPUT_ID} />
      </div>
    </details>
  );
}
