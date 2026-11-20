"use client";

import { useTranslations } from "next-intl";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/lib/auth/auth-client";
import type { CartErrorKey } from "@/lib/cart/action-state";


export type CartNoticeInput =
  | { kind: "added" | "addedCapped" | "removed"; productName: string }
  | { kind: "stockCapped"; productName: string; available: number }
  | { kind: "error"; error: CartErrorKey };

type CartContextValue = {
  /** The cart's total quantity; `null` until known (or when it could not be read). */
  totalQuantity: number | null;
  setTotalQuantity: (total: number) => void;
  showNotice: (notice: CartNoticeInput) => void;
};

const HOTKEY_PLACEHOLDER = "{hotkey}";

const CartContext = createContext<CartContextValue | null>(null);

export function useCart(): CartContextValue {
  const value = use(CartContext);
  if (!value) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return value;
}

function isSummary(body: unknown): body is { totalQuantity: number } {
  return (
    typeof body === "object" &&
    body !== null &&
    "totalQuantity" in body &&
    typeof body.totalQuantity === "number" &&
    Number.isSafeInteger(body.totalQuantity)
  );
}

/** The count from `GET /api/cart`, or null when it could not be read. */
async function loadTotalQuantity(): Promise<number | null> {
  try {
    const response = await fetch("/api/cart", { cache: "no-store", credentials: "same-origin" });
    const body: unknown = response.ok ? await response.json() : null;
    return isSummary(body) ? body.totalQuantity : null;
  } catch {
    return null;
  }
}

/**
 * The cart state every page shares (specs/006-shopping-cart research R2, R7, R10,
 * contracts/ui-cart.md "CartProvider"). The count is read in the browser from `GET /api/cart`,
 * so catalog pages stay static. It is read again when the logged-in user changes (login and
 * logout), when the page comes back from the back/forward cache, and when the tab becomes
 * visible again (a change made in another tab). One notice shows at a time; a new one replaces it.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("cart");
  const { data: session, isPending: sessionPending } = useSession();
  const userId = session?.user.id ?? null;
  const [totalQuantity, setTotalQuantityState] = useState<number | null>(null);
  const [notice, setNotice] = useState<(CartNoticeInput & { id: number }) | null>(null);
  const requestId = useRef(0);
  const noticeId = useRef(0);

  const refetch = useCallback(() => {
    const id = ++requestId.current;
    void loadTotalQuantity().then((total) => {
      // Ignore answers to older requests: a newer change or fetch has already set the count.
      if (id === requestId.current) setTotalQuantityState(total);
    });
  }, []);

  const setTotalQuantity = useCallback((total: number) => {
    requestId.current += 1;
    setTotalQuantityState(total);
  }, []);

  const showNotice = useCallback((input: CartNoticeInput) => {
    noticeId.current += 1;
    setNotice({ ...input, id: noticeId.current });
  }, []);

  // First read, and again whenever the logged-in user changes (FR-024, FR-026).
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

  const value = useMemo(
    () => ({ totalQuantity, setTotalQuantity, showNotice }),
    [totalQuantity, setTotalQuantity, showNotice],
  );

  return (
    <CartContext value={value}>
      <ToastProvider label={t("toast.announcement")}>
        {children}
        {notice ? (
          <Toast
            key={notice.id}
            data-slot="cart-toast"
            data-kind={notice.kind}
            variant={notice.kind === "error" ? "destructive" : "default"}
            onOpenChange={(open) => {
              if (!open) setNotice((current) => (current?.id === notice.id ? null : current));
            }}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {notice.kind === "error" ? (
                <ToastTitle>{t(`errors.${notice.error}`)}</ToastTitle>
              ) : (
                <>
                  <ToastTitle>
                    {notice.kind === "stockCapped"
                      ? t("toast.stockCapped", { name: notice.productName, available: notice.available })
                      : t(`toast.${notice.kind}`, { name: notice.productName })}
                  </ToastTitle>
                  {notice.kind === "removed" ? null : (
                    <ToastDescription asChild>
                      <div>
                        <ToastAction altText={t("toast.viewCart")} asChild>
                          <Link
                            href="/cart"
                            data-slot="cart-toast-link"
                            className="label-caps inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
                          >
                            {t("toast.viewCart")}
                          </Link>
                        </ToastAction>
                      </div>
                    </ToastDescription>
                  )}
                </>
              )}
            </div>
            <ToastClose closeLabel={t("toast.close")} />
          </Toast>
        ) : null}
        {/* Radix fills in the real hotkey (F8) where "{hotkey}" stands. */}
        <ToastViewport data-slot="cart-toasts" label={t("toast.region", { hotkey: HOTKEY_PLACEHOLDER })} />
      </ToastProvider>
    </CartContext>
  );
}
