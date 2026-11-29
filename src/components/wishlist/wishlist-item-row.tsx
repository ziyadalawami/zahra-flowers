"use client";

import { createContext, use, useCallback, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

const HideRowContext = createContext<(hidden: boolean) => void>(() => {});

/**
 * The list item around one saved product. "Remove" hides it at once and shows it again only if
 * the removal fails (owner's choice 2026-11-25, like the heart); the page refresh after success
 * then drops it for good. Without JavaScript nothing is hidden: the post redirects instead.
 *
 * Hiding runs in a view transition (design-motion 2026-11-29, "glide"; globals.css, "Removing a
 * line"): the card fades and the others glide to their new places, across the grid's columns. The
 * rows are named only for that moment, so no other transition on the page picks them up.
 */
export function WishlistItemRow({ productSlug, children }: { productSlug: string; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const rowRef = useRef<HTMLLIElement>(null);

  const hideRow = useCallback((next: boolean) => {
    const row = rowRef.current;
    const rows = Array.from(row?.parentElement?.children ?? []).filter(
      (element): element is HTMLElement => element instanceof HTMLElement && !element.hidden,
    );
    if (!next || !row || typeof document.startViewTransition !== "function") {
      setHidden(next);
      return;
    }
    rows.forEach((element, index) => {
      element.style.setProperty("view-transition-name", `wishlist-row-${index}`);
      element.style.setProperty("view-transition-class", element === row ? "list-gone" : "list-move");
    });
    const transition = document.startViewTransition(() => flushSync(() => setHidden(true)));
    void transition.finished.finally(() => {
      for (const element of rows) {
        element.style.removeProperty("view-transition-name");
        element.style.removeProperty("view-transition-class");
      }
    });
  }, []);

  return (
    <li ref={rowRef} data-slot="wishlist-item" data-product-slug={productSlug} hidden={hidden}>
      <HideRowContext value={hideRow}>{children}</HideRowContext>
    </li>
  );
}

/** Hides (`true`) or shows again (`false`) the surrounding wishlist row. */
export function useHideRow(): (hidden: boolean) => void {
  return use(HideRowContext);
}
