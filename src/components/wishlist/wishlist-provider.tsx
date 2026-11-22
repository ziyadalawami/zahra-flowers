"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCart } from "@/components/cart/cart-provider";
import { useSession } from "@/lib/auth/auth-client";
import { WISHLIST_NOTICE_PARAM } from "@/lib/wishlist/wishlist-rules";

type WishlistContextValue = {
  /** Whether the product is saved, as far as the browser knows. Always false for guests. */
  isSaved: (slug: string) => boolean;
  /** True once the saved set is known (at once for guests). */
  ready: boolean;
  markSaved: (slug: string) => void;
  markRemoved: (slug: string) => void;
};

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function useWishlist(): WishlistContextValue {
  const value = use(WishlistContext);
  if (!value) {
    throw new Error("useWishlist must be used inside WishlistProvider");
  }
  return value;
}

function isSlugList(body: unknown): body is { slugs: string[] } {
  return (
    typeof body === "object" &&
    body !== null &&
    "slugs" in body &&
    Array.isArray(body.slugs) &&
    body.slugs.every((slug) => typeof slug === "string")
  );
}

/** The saved slugs from `GET /api/wishlist`, or null when they could not be read. */
async function loadSavedSlugs(): Promise<string[] | null> {
  try {
    const response = await fetch("/api/wishlist", { cache: "no-store", credentials: "same-origin" });
    const body: unknown = response.ok ? await response.json() : null;
    return isSlugList(body) ? body.slugs : null;
  } catch {
    return null;
  }
}

/**
 * Which products the logged-in customer has saved, for every heart on the page
 * (specs/016-wishlist research R2, contracts/ui-wishlist.md "WishlistProvider"). Read in the
 * browser so catalog pages stay static (FR-025). Read again when the logged-in user changes,
 * when the page comes back from the back/forward cache and when the tab becomes visible, like
 * the cart count. Guests never fetch: every heart is an outline (FR-007).
 *
 * It also shows the "wishlist full" notice once after a login that could not save the product a
 * guest chose (research R5), then removes the parameter from the address.
 */
export function WishlistProvider({ children }: { children: ReactNode }) {
  const { showNotice } = useCart();
  const { data: session, isPending: sessionPending } = useSession();
  const userId = session?.user.id ?? null;
  // The set belongs to the user it was read for, so another user (or a guest) never sees it.
  const [saved, setSaved] = useState<{ userId: string; slugs: ReadonlySet<string> } | null>(null);
  const requestId = useRef(0);

  const refetch = useCallback(() => {
    if (!userId) return;
    const id = ++requestId.current;
    void loadSavedSlugs().then((slugs) => {
      // Ignore answers to older requests and keep the current set when the read failed.
      if (id !== requestId.current || slugs === null) return;
      setSaved({ userId, slugs: new Set(slugs) });
    });
  }, [userId]);

  // First read, and again whenever the logged-in user changes (login and logout).
  useEffect(() => {
    if (sessionPending) return;
    refetch();
  }, [userId, sessionPending, refetch]);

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

  // The notice a login redirect may carry (research R5): shown once, then removed from the URL.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(WISHLIST_NOTICE_PARAM) !== "full") return;
    url.searchParams.delete(WISHLIST_NOTICE_PARAM);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    showNotice({ kind: "wishlistFull" });
  }, [showNotice]);

  const update = useCallback(
    (change: (slugs: Set<string>) => void) => {
      if (!userId) return;
      // A change made here is newer than any read still in flight.
      requestId.current += 1;
      setSaved((current) => {
        const slugs = new Set(current?.userId === userId ? current.slugs : []);
        change(slugs);
        return { userId, slugs };
      });
    },
    [userId],
  );

  const markSaved = useCallback((slug: string) => update((slugs) => slugs.add(slug)), [update]);
  const markRemoved = useCallback((slug: string) => update((slugs) => slugs.delete(slug)), [update]);

  const current = userId !== null && saved?.userId === userId ? saved.slugs : null;
  const isSaved = useCallback((slug: string) => current?.has(slug) ?? false, [current]);
  const ready = !sessionPending && (userId === null || current !== null);

  const value = useMemo(
    () => ({ isSaved, ready, markSaved, markRemoved }),
    [isSaved, ready, markSaved, markRemoved],
  );

  return <WishlistContext value={value}>{children}</WishlistContext>;
}
