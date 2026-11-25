"use client";

import { LoaderCircleIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { moveToCartAction, removeFromWishlistAction } from "@/app/[locale]/wishlist/actions";
import { useCart } from "@/components/cart/cart-provider";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { INITIAL_WISHLIST_ACTION_STATE, type WishlistActionState } from "@/lib/wishlist/action-state";
import { useHideRow } from "./wishlist-item-row";
import { useWishlist } from "./wishlist-provider";

type ItemProps = { productSlug: string; productName: string };

const subscribeNothing = () => () => {};

function useHydrated(): boolean {
  return useSyncExternalStore(subscribeNothing, () => true, () => false);
}

/**
 * Handles one answer of a wishlist page action once hydrated: the header count, the hearts and
 * the shared notice (specs/016-wishlist FR-016, research R6, R9), then refreshes the page so the
 * row disappears (after the notice, like the cart line: the row's removal unmounts this form). Without JavaScript the action redirects back to the
 * page with the result in the address instead, and the page shows it (`WishlistPageNotice`).
 */
function useAnswer(
  state: WishlistActionState,
  productSlug: string,
  productName: string,
  onFailed?: () => void,
) {
  const hydrated = useHydrated();
  const { setTotalQuantity, showNotice } = useCart();
  const { markRemoved } = useWishlist();
  const router = useRouter();
  const handledNonce = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!hydrated || state.status === "idle" || handledNonce.current === state.nonce) return;
    handledNonce.current = state.nonce;
    if (state.status === "success") {
      markRemoved(productSlug);
      if (state.totalQuantity !== null) setTotalQuantity(state.totalQuantity);
      showNotice({
        kind: state.kind === "moved" ? "wishlistMoved" : "wishlistRemoved",
        productName: state.productName ?? productName,
      });
    } else {
      // "notSaved": it was already gone, so the row stays hidden until the refresh drops it.
      if (state.error === "notSaved") markRemoved(productSlug);
      else onFailed?.();
      showNotice({ kind: "wishlistError", error: state.error });
    }
    router.refresh();
  }, [hydrated, state, productSlug, productName, onFailed, markRemoved, setTotalQuantity, showNotice, router]);

  return hydrated;
}

/**
 * "Move to cart" (FR-012–FR-014): one unit into the cart and out of the wishlist. Disabled and
 * labelled "Out of stock" for sold-out products, like the cart button (the server refuses anyway).
 */
export function MoveToCartForm({ productSlug, productName, available }: ItemProps & { available: boolean }) {
  const t = useTranslations("wishlist");
  const tCatalog = useTranslations("catalog");
  const locale = useLocale();
  const [state, formAction, isPending] = useActionState(moveToCartAction, INITIAL_WISHLIST_ACTION_STATE);
  const hydrated = useAnswer(state, productSlug, productName);

  return (
    <form action={formAction} data-slot="wishlist-move" className="contents">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="productSlug" value={productSlug} />
      <input type="hidden" name="enhanced" value={hydrated ? "1" : ""} />
      <Button
        type="submit"
        disabled={isPending || !available}
        aria-disabled={!available || undefined}
        aria-busy={isPending || undefined}
        aria-label={available ? t("moveNamed", { name: productName }) : undefined}
        data-slot="wishlist-move-button"
      >
        {isPending ? (
          <LoaderCircleIcon aria-hidden="true" strokeWidth={1.25} className="size-5 animate-spin motion-reduce:animate-none" />
        ) : null}
        {!available ? tCatalog("outOfStock") : isPending ? t("moving") : t("move")}
      </Button>
    </form>
  );
}

/**
 * "Remove" (FR-015): no confirmation step, since saving again is one press. Once hydrated the row
 * hides as soon as it is pressed and comes back with the error notice if the removal fails.
 */
export function RemoveFromWishlistForm({ productSlug, productName }: ItemProps) {
  const t = useTranslations("wishlist");
  const locale = useLocale();
  const [state, formAction, isPending] = useActionState(removeFromWishlistAction, INITIAL_WISHLIST_ACTION_STATE);
  const hideRow = useHideRow();
  const showRow = useCallback(() => hideRow(false), [hideRow]);
  const hydrated = useAnswer(state, productSlug, productName, showRow);

  return (
    <form
      action={formAction}
      onSubmit={hydrated ? () => hideRow(true) : undefined}
      data-slot="wishlist-remove"
      className="contents"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="productSlug" value={productSlug} />
      <input type="hidden" name="enhanced" value={hydrated ? "1" : ""} />
      <Button
        type="submit"
        variant="ghost"
        disabled={isPending}
        aria-busy={isPending || undefined}
        aria-label={t("removeNamed", { name: productName })}
        data-slot="wishlist-remove-button"
      >
        {isPending ? t("removing") : t("remove")}
      </Button>
    </form>
  );
}
