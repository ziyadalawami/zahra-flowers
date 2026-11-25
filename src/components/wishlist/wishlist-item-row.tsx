"use client";

import { createContext, use, useState, type ReactNode } from "react";

const HideRowContext = createContext<(hidden: boolean) => void>(() => {});

/**
 * The list item around one saved product. "Remove" hides it at once and shows it again only if
 * the removal fails (owner's choice 2026-11-25, like the heart); the page refresh after success
 * then drops it for good. Without JavaScript nothing is hidden: the post redirects instead.
 */
export function WishlistItemRow({ productSlug, children }: { productSlug: string; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  return (
    <li data-slot="wishlist-item" data-product-slug={productSlug} hidden={hidden}>
      <HideRowContext value={setHidden}>{children}</HideRowContext>
    </li>
  );
}

/** Hides (`true`) or shows again (`false`) the surrounding wishlist row. */
export function useHideRow(): (hidden: boolean) => void {
  return use(HideRowContext);
}
