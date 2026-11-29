"use client";

import { InfoIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useSyncExternalStore } from "react";
import { dismissCartNoticesAction } from "@/app/[locale]/cart/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { INITIAL_CART_ACTION_STATE, type CartActionState } from "@/lib/cart/action-state";
import type { CartPageNotice } from "@/lib/cart/localize-cart";

/**
 * Things the shopper should know about their cart (specs/006-shopping-cart FR-020, FR-025,
 * research R9, R13): products that left the store, and what a login merge changed. They stay on
 * every visit until dismissed. With JavaScript, "Dismiss" folds them away at once (globals.css,
 * "Folding away"), and they come back if dismissing fails.
 */
const subscribeNothing = () => () => {};

export function CartNotices({ notices }: { notices: readonly CartPageNotice[] }) {
  const t = useTranslations("cart");
  const locale = useLocale();
  const [state, formAction, pending] = useActionState<CartActionState, FormData>(
    dismissCartNoticesAction,
    INITIAL_CART_ACTION_STATE,
  );
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const formRef = useRef<HTMLFormElement>(null);

  // Dismissing failed: unfold again so the error shows.
  useEffect(() => {
    if (state.status === "error") formRef.current?.closest('[data-slot="cart-notices-fold"]')?.removeAttribute("data-leaving");
  }, [state]);

  return (
    <Alert data-slot="cart-notices" role="status">
      <InfoIcon aria-hidden="true" strokeWidth={1.25} />
      <AlertTitle>{t("notices.title")}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <ul className="flex list-disc flex-col gap-1 ps-5">
          {notices.map((notice) => (
            <li key={notice.kind}>
              {notice.kind === "productsRemoved"
                ? t("notices.productsRemoved", { count: notice.count })
                : t(`notices.${notice.kind}`)}
            </li>
          ))}
        </ul>
        {state.status === "error" ? (
          <p role="alert" className="text-destructive">
            {t(`errors.${state.error}`)}
          </p>
        ) : null}
        <form
          ref={formRef}
          action={formAction}
          onSubmit={
            hydrated
              ? (event) => event.currentTarget.closest('[data-slot="cart-notices-fold"]')?.setAttribute("data-leaving", "")
              : undefined
          }
        >
          <input type="hidden" name="locale" value={locale} />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={pending}
            aria-busy={pending || undefined}
            data-slot="cart-notices-dismiss"
          >
            {t("notices.dismiss")}
          </Button>
        </form>
      </AlertDescription>
    </Alert>
  );
}
