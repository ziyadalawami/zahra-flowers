"use client";

import { LoaderCircleIcon, Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { fitCartLineAction, removeCartItemAction, setCartQuantityAction } from "@/app/[locale]/cart/actions";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { INITIAL_CART_ACTION_STATE, type CartActionState } from "@/lib/cart/action-state";
import type { LineAvailability } from "@/lib/cart/localize-cart";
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
  /** Short or out of stock (specs/011-product-inventory FR-011, contracts/ui-stock.md "Cart line"). */
  availability: LineAvailability;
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
export function CartLineShell({ slug, name, quantity, photo, unitPrice, lineTotal, availability }: CartLineShellProps) {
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
  const [fitState, fitFormAction, fitPending] = useActionState<CartActionState, FormData>(
    fitCartLineAction,
    INITIAL_CART_ACTION_STATE,
  );
  // Quantity errors show in the line; a failed removal also shows a toast.
  useHandleAnswer(setState, hydrated, false);
  useHandleAnswer(fitState, hydrated, false);
  // The remove action does not refresh the page itself, so this line can show its notice first.
  useHandleAnswer(removeState, hydrated, true, router.refresh);

  const pending = setPending || removePending || fitPending;
  const error =
    setState.status === "error"
      ? setState.error
      : fitState.status === "error"
        ? fitState.error
        : removeState.status === "error"
          ? removeState.error
          : null;
  // A quantity the stock lowered, shown in the line with or without JavaScript (FR-010).
  const cappedTo =
    setState.status === "success" && setState.notice === "stockCapped" ? (setState.available ?? null) : null;
  const errorId = `cart-line-error-${slug}`;
  const stockId = `cart-line-stock-${slug}`;
  const inputId = `cart-quantity-${slug}`;
  const outOfStock = availability.kind === "outOfStock";
  const describedBy = [availability.kind === "ok" ? null : stockId, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <li
      data-slot="cart-line"
      data-product-slug={slug}
      data-availability={availability.kind}
      aria-busy={pending || undefined}
      className={cn(
        "flex gap-4 border-b border-border py-5 transition-opacity duration-150 first:pt-0 sm:gap-6",
        pending && "opacity-60",
      )}
    >
      {/* A sold-out line dims only its photo: dimming the text would break WCAG AA contrast. */}
      <div className={cn("shrink-0 self-start transition-opacity duration-150", outOfStock && !pending && "opacity-70")}>{photo}</div>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {/* Phones: the line total always sits under the price, whatever the name's length. */}
        <div className="flex flex-col gap-x-6 gap-y-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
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
            {availability.kind === "short" ? (
              <p id={stockId} data-slot="cart-line-stock" className="text-sm font-medium text-warning">
                {t("line.onlyAvailable", { available: availability.available })}
              </p>
            ) : outOfStock ? (
              <p id={stockId} data-slot="cart-line-stock" className="text-sm font-medium text-foreground">
                {t("line.outOfStock")}
              </p>
            ) : null}
          </div>
          <p className="flex items-baseline gap-2">
            <span className="text-sm text-muted-foreground">{t("line.lineTotal")}</span>
            <span data-slot="cart-line-total" className="text-lg text-foreground">
              {lineTotal}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {outOfStock ? null : (
            <div className="flex flex-wrap items-center gap-3">
              <form action={setFormAction} data-slot="cart-quantity-form" aria-describedby={describedBy || undefined}>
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
              {availability.kind === "short" ? (
                <form action={fitFormAction} data-slot="cart-fit-form">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="productSlug" value={slug} />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    aria-describedby={stockId}
                    data-slot="cart-fit-to-stock"
                  >
                    {fitPending ? (
                      <LoaderCircleIcon
                        aria-hidden="true"
                        strokeWidth={1.25}
                        className="animate-spin motion-reduce:animate-none"
                      />
                    ) : null}
                    {t("line.fitToStock", { available: availability.available })}
                  </Button>
                </form>
              ) : null}
            </div>
          )}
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
        {cappedTo !== null ? (
          <p role="status" data-slot="cart-line-capped" className="text-sm text-muted-foreground">
            {t("notices.stockCapped", { available: cappedTo })}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} role="alert" data-slot="cart-line-error" className="text-sm text-destructive">
            {t(`errors.${error}`)}
          </p>
        ) : null}
      </div>
    </li>
  );
}
