"use client";

import { LoaderCircleIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useSyncExternalStore } from "react";
import { addToCartAction } from "@/app/[locale]/cart/actions";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { INITIAL_CART_ACTION_STATE, type CartActionState } from "@/lib/cart/action-state";
import { cn } from "@/lib/utils";
import { useCart } from "./cart-provider";
import { QuantityStepper } from "./quantity-stepper";

type AddToCartFormProps = {
  productSlug: string;
  productName: string;
  /** `card`: one outline button that adds 1. `page`: a quantity control and a large button. */
  variant: "card" | "page";
  /**
   * False when the product is out of stock (specs/011-product-inventory FR-007, contracts/ui-stock.md):
   * the button keeps its size but is disabled and says so, and the page variant has no quantity
   * control. The form stays, so the layout doesn't jump; the server refuses a post anyway.
   */
  available: boolean;
  className?: string;
};

const subscribeNothing = () => () => {};

/**
 * "Add to cart" (specs/006-shopping-cart US1, FR-001–FR-006, contracts/ui-cart.md
 * "AddToCartForm"). A form bound to `addToCartAction`, so it works before hydration and without
 * JavaScript; then the answer is shown inline under the button. Once hydrated, the answer updates
 * the header count and shows a notice instead.
 */
export function AddToCartForm({ productSlug, productName, variant, available, className }: AddToCartFormProps) {
  const t = useTranslations("cart");
  const tCatalog = useTranslations("catalog");
  const locale = useLocale();
  const { setTotalQuantity, showNotice } = useCart();
  const [state, formAction, isPending] = useActionState<CartActionState, FormData>(
    addToCartAction,
    INITIAL_CART_ACTION_STATE,
  );
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const handledNonce = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!hydrated || state.status === "idle" || handledNonce.current === state.nonce) return;
    handledNonce.current = state.nonce;
    if (state.status === "success") {
      setTotalQuantity(state.totalQuantity);
      if (state.notice === "stockCapped" && state.productName) {
        showNotice({ kind: "stockCapped", productName: state.productName, available: state.available ?? 0 });
      } else if (state.notice && state.productName) {
        showNotice({ kind: state.notice === "addedCapped" ? "addedCapped" : "added", productName: state.productName });
      }
    } else {
      if (state.totalQuantity !== null) setTotalQuantity(state.totalQuantity);
      showNotice({ kind: "error", error: state.error });
    }
  }, [hydrated, state, setTotalQuantity, showNotice]);

  const inputId = `quantity-${productSlug}`;

  return (
    <form
      action={formAction}
      data-slot="add-to-cart"
      data-variant={variant}
      className={cn("flex flex-col gap-3", className)}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="productSlug" value={productSlug} />
      <div className={cn("flex gap-3", variant === "page" ? "flex-wrap items-end" : "flex-col")}>
        {variant === "page" && available ? (
          <QuantityStepper
            defaultValue={1}
            productName={productName}
            inputId={inputId}
            submitOnChange={false}
            showLabel
          />
        ) : null}
        <Button
          type="submit"
          variant={variant === "page" ? "default" : "outline"}
          size={variant === "page" ? "lg" : "default"}
          disabled={isPending || !available}
          aria-disabled={!available || undefined}
          aria-busy={isPending || undefined}
          data-slot="add-to-cart-button"
          data-available={available}
          className={variant === "page" ? "min-w-48 flex-1 sm:flex-none" : "w-full"}
        >
          {isPending ? (
            <LoaderCircleIcon aria-hidden="true" strokeWidth={1.25} className="size-5 animate-spin motion-reduce:animate-none" />
          ) : null}
          {!available ? tCatalog("outOfStock") : isPending ? t("adding") : t("add")}
        </Button>
      </div>
      {!hydrated && state.status !== "idle" ? (
        <p
          role="status"
          data-slot="add-to-cart-status"
          className={cn("reveal text-sm leading-6", state.status === "error" ? "text-destructive" : "text-muted-foreground")}
        >
          {state.status === "error"
            ? t(`errors.${state.error}`)
            : state.notice === "stockCapped"
              ? t("toast.stockCapped", { name: state.productName ?? productName, available: state.available ?? 0 })
              : t(state.notice === "addedCapped" ? "toast.addedCapped" : "toast.added", {
                  name: state.productName ?? productName,
                })}{" "}
          {state.status === "success" ? (
            <Link href="/cart" className="font-medium text-primary underline underline-offset-4">
              {t("toast.viewCart")}
            </Link>
          ) : null}
        </p>
      ) : null}
    </form>
  );
}
