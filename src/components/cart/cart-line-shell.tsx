"use client";

import { LoaderCircleIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { removeCartItemAction, setCartQuantityAction } from "@/app/[locale]/cart/actions";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { INITIAL_CART_ACTION_STATE, type CartActionState } from "@/lib/cart/action-state";
import { cn } from "@/lib/utils";
import { useCart } from "./cart-provider";
import { QuantityStepper } from "./quantity-stepper";

type CartLineShellProps = {
  slug: string;
  name: string;
  quantity: number;
  /** The photo, rendered on the server. */
  photo: ReactNode;
  /** `Price` elements, rendered on the server (constitution Principle VIII). */
  unitPrice: ReactNode;
  lineTotal: ReactNode;
};

const subscribeNothing = () => () => {};

/** Applies an action's answer once: header count, and a toast when there is something to say. */
function useHandleAnswer(
  state: CartActionState,
  hydrated: boolean,
  toastErrors: boolean,
  afterSuccess?: () => void,
) {
  const { setTotalQuantity, showNotice } = useCart();
  const handled = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!hydrated || state.status === "idle" || handled.current === state.nonce) return;
    handled.current = state.nonce;
    if (state.status === "success") {
      setTotalQuantity(state.totalQuantity);
      if (state.notice === "removed" && state.productName) {
        showNotice({ kind: "removed", productName: state.productName });
      }
      afterSuccess?.();
    } else {
      if (state.totalQuantity !== null) setTotalQuantity(state.totalQuantity);
      if (toastErrors) showNotice({ kind: "error", error: state.error });
    }
  }, [hydrated, state, toastErrors, afterSuccess, setTotalQuantity, showNotice]);
}

/**
 * One cart line's interactive part (specs/006-shopping-cart US2, contracts/ui-cart.md
 * "CartLine"): the quantity form and the remove form, each bound to its Server Action so it works
 * without JavaScript. After a change the page refreshes on the server, so prices and totals always
 * come from the server. While a form is pending the line is busy and dimmed.
 */
export function CartLineShell({ slug, name, quantity, photo, unitPrice, lineTotal }: CartLineShellProps) {
  const t = useTranslations("cart");
  const locale = useLocale();
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const router = useRouter();
  const [setState, setFormAction, setPending] = useActionState<CartActionState, FormData>(
    setCartQuantityAction,
    INITIAL_CART_ACTION_STATE,
  );
  const [removeState, removeFormAction, removePending] = useActionState<CartActionState, FormData>(
    removeCartItemAction,
    INITIAL_CART_ACTION_STATE,
  );
  // Quantity errors show in the line; a failed removal also shows a toast.
  useHandleAnswer(setState, hydrated, false);
  // The remove action does not refresh the page itself, so this line can show its notice first.
  useHandleAnswer(removeState, hydrated, true, router.refresh);

  const pending = setPending || removePending;
  const error =
    setState.status === "error" ? setState.error : removeState.status === "error" ? removeState.error : null;
  const errorId = `cart-line-error-${slug}`;
  const inputId = `cart-quantity-${slug}`;

  return (
    <li
      data-slot="cart-line"
      data-product-slug={slug}
      aria-busy={pending || undefined}
      className={cn(
        "flex gap-4 border-b border-border py-5 transition-opacity duration-150 first:pt-0 sm:gap-6",
        pending && "opacity-60",
      )}
    >
      {photo}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="font-display text-xl leading-snug text-foreground break-words">
              <Link
                href={`/products/${slug}`}
                data-slot="cart-line-name"
                className="rounded-sm underline-offset-4 hover:underline"
              >
                {name}
              </Link>
            </h2>
            <p className="text-sm text-muted-foreground">
              <span className="sr-only">{t("line.unitPrice")} </span>
              <span data-slot="cart-unit-price">{unitPrice}</span>
            </p>
          </div>
          <p className="flex items-baseline gap-2">
            <span className="text-sm text-muted-foreground">{t("line.lineTotal")}</span>
            <span data-slot="cart-line-total" className="text-lg text-foreground">
              {lineTotal}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form action={setFormAction} data-slot="cart-quantity-form" aria-describedby={error ? errorId : undefined}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="productSlug" value={slug} />
            <QuantityStepper
              // Remount after each answer so the field shows the saved quantity again.
              key={`${quantity}-${setState.nonce ?? ""}`}
              defaultValue={quantity}
              productName={name}
              inputId={inputId}
              submitOnChange
              disabled={pending}
              invalid={setState.status === "error" && setState.error === "invalidQuantity"}
            />
          </form>
          <form action={removeFormAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="productSlug" value={slug} />
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              disabled={pending}
              aria-label={t("line.remove", { name })}
              data-slot="cart-remove"
              className="-me-2"
            >
              {removePending ? (
                <LoaderCircleIcon aria-hidden="true" strokeWidth={1.25} className="animate-spin motion-reduce:animate-none" />
              ) : (
                <Trash2Icon aria-hidden="true" strokeWidth={1.25} />
              )}
              {t("line.removeShort")}
            </Button>
          </form>
        </div>
        {error ? (
          <p id={errorId} role="alert" data-slot="cart-line-error" className="text-sm text-destructive">
            {t(`errors.${error}`)}
          </p>
        ) : null}
      </div>
    </li>
  );
}
