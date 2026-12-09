"use client";

import { useEffect } from "react";

/**
 * Reads again when the visitor comes back: to the tab, or to the page through the back and
 * forward cache, where the count may be out of date (cleanup 2026-12-09, from the cart and
 * wishlist providers).
 */
export function useRefetchOnReturn(refetch: () => void) {
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) refetch();
    }
    function handleVisibility() {
      if (document.visibilityState === "visible") refetch();
    }
    window.addEventListener("pageshow", handlePageShow);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refetch]);
}
