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
  className?: string;
};

const subscribeNothing = () => () => {};

/**
 * "Add to cart" (specs/006-shopping-cart US1, FR-001–FR-006, contracts/ui-cart.md
 * "AddToCartForm"). A form bound to `addToCartAction`, so it works before hydration and without
 * JavaScript; then the answer is shown inline under the button. Once hydrated, the answer updates
 * the header count and shows a notice instead.
 */
export function AddToCartForm({ productSlug, productName, variant, className }: AddToCartFormProps) {
  const t = useTranslations("cart");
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
      if (state.notice && state.productName) {
        showNotice({ kind: state.notice === "removed" ? "added" : state.notice, productName: state.productName });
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
        {variant === "page" ? (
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
          disabled={isPending}
          aria-busy={isPending || undefined}
          data-slot="add-to-cart-button"
          className={variant === "page" ? "min-w-48 flex-1 sm:flex-none" : "w-full"}
        >
          {isPending ? (
            <LoaderCircleIcon aria-hidden="true" strokeWidth={1.25} className="size-5 animate-spin motion-reduce:animate-none" />
          ) : null}
          {isPending ? t("adding") : t("add")}
        </Button>
      </div>
      {!hydrated && state.status !== "idle" ? (
        <p
          role="status"
          data-slot="add-to-cart-status"
          className={cn("text-sm leading-6", state.status === "error" ? "text-destructive" : "text-muted-foreground")}
        >
          {state.status === "error"
            ? t(`errors.${state.error}`)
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
