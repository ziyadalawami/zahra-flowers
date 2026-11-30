"use client";

import { createContext, useContext } from "react";

/**
 * Whether the phone menu's links may prefetch yet (design-motion 2026-11-30). Opening the menu
 * brings its links into view, and Next.js prefetches every one of them at once; on a phone that
 * work landed in the middle of the panel's slide and made it skip frames. The menu sets this to
 * `false` until the panel has slid in, so its links wait and then prefetch as usual. Outside the
 * menu there is no provider and links prefetch as Next.js decides.
 */
export const MenuPrefetchContext = createContext<false | undefined>(undefined);

/** The `prefetch` prop for a link that may sit in the phone menu. */
export function useMenuPrefetch(): false | undefined {
  return useContext(MenuPrefetchContext);
}
