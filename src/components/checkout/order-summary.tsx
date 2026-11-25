import type { ReactNode } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { formatStorePrice } from "@/lib/money";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { CartView } from "@/lib/cart/localize-cart";
import { DeliverySlotText } from "@/components/orders/delivery-slot-text";
import type { IsoDate } from "@/lib/checkout/delivery-date";
import { formatDeliveryDate } from "@/lib/locale-format";
import type { OrderSlotView } from "@/lib/checkout/localize-order";
import type { OrderTotals } from "@/lib/checkout/order-pricing";
import { env } from "@/lib/env";
import { CheckoutCartList } from "./checkout-cart-list";

export type OrderSummaryDetails = {
  recipientName: string;
  recipientPhone: string;
  recipientIsBuyer: boolean;
  addressStreet: string;
  addressArea: string;
  addressCity: string;
  addressNotes: string | null;
  deliveryDate: IsoDate;
  /** The chosen slot with its current times (specs/012-delivery-slots-fee FR-009). */
  slot: OrderSlotView | null;
  giftMessage: string | null;
};

/**
 * Everything about the order before it is placed (specs/007-checkout FR-013–FR-016,
 * contracts/ui-checkout.md "OrderSummary"): products, recipient and address, date, gift message
 * and how payment works. Text the customer typed keeps its own direction (`<bdi>`, or `dir="auto"`
 * for the gift message) while lines stay aligned with the page.
 *
 * `split` lays it out like the details page (redesign 2026-11-25): the delivery details and the
 * `children` (the coupon and payment forms) on the left, the products and totals in the same
 * "Your order" card on the right, which stays in view on wide screens.
 */
export async function OrderSummary({
  cart,
  details,
  totals,
  discount = null,
  showPayment = true,
  split = false,
  cardHeading,
  children,
}: {
  cart: Pick<CartView, "lines" | "totalMinor">;
  details: OrderSummaryDetails;
  /** From `orderTotals` with the current fee: the total the recipient pays (012 FR-012). */
  totals: OrderTotals;
  /** The applied coupon and its discount (specs/018-discount-coupons FR-010). */
  discount?: { code: string; amountMinor: number } | null;
  /** The review page shows the payment choice in its form instead (specs/015-card-payments R14). */
  showPayment?: boolean;
  /** Two columns with the products in a card (the review page). */
  split?: boolean;
  /** The card's heading when `split` ("Your order"); otherwise the list says "Products". */
  cardHeading?: string;
  /** Shown under the details when `split`. */
  children?: ReactNode;
}) {
  const t = await getTranslations("checkout.summary");
  const tPayment = await getTranslations("checkout.payment");
  const format = await getFormatter();
  const total = formatStorePrice(format, totals.totalMinor, env.STORE_CURRENCY);

  const products = (
    <CheckoutCartList
      cart={cart}
      heading={split && cardHeading ? cardHeading : t("products")}
      headingId="summary-products"
      totals={totals}
      discount={discount}
    />
  );
  const recap = (
    <>

      <section aria-labelledby="summary-deliver-to" className="flex flex-col gap-2">
        <h2 id="summary-deliver-to" className="font-display text-2xl text-foreground">
          {t("deliverTo")}
        </h2>
        <address data-slot="summary-address" className="flex flex-col gap-1 not-italic text-foreground">
          <span className="font-medium">
            <bdi>{details.recipientName}</bdi>
          </span>
          <span className="tabular-nums">
            <bdi dir="ltr">{details.recipientPhone}</bdi>
          </span>
          <span><bdi>{details.addressStreet}</bdi></span>
          <span><bdi>{details.addressArea}</bdi></span>
          <span><bdi>{details.addressCity}</bdi></span>
          {details.addressNotes ? (
            <span className="whitespace-pre-line text-muted-foreground">
              <bdi>{details.addressNotes}</bdi>
            </span>
          ) : null}
        </address>
      </section>

      <section aria-labelledby="summary-date" className="flex flex-col gap-2">
        <h2 id="summary-date" className="font-display text-2xl text-foreground">
          {t("deliveryDate")}
        </h2>
        <p data-slot="summary-date" className="text-foreground">
          {formatDeliveryDate(format, details.deliveryDate)}
        </p>
        <p className="text-foreground">
          <DeliverySlotText slot={details.slot} />
        </p>
      </section>

      <section aria-labelledby="summary-gift" className="flex flex-col gap-2">
        <h2 id="summary-gift" className="font-display text-2xl text-foreground">
          {t("giftMessage")}
        </h2>
        {details.giftMessage ? (
          <p data-slot="summary-gift" dir="auto" className="whitespace-pre-line text-foreground">
            {details.giftMessage}
          </p>
        ) : (
          <p data-slot="summary-gift" className="text-muted-foreground">
            {t("noGiftMessage")}
          </p>
        )}
      </section>

      {showPayment ? (
      <section aria-labelledby="summary-payment" className="flex flex-col gap-2">
        <h2 id="summary-payment" className="font-display text-2xl text-foreground">
          {t("payment")}
        </h2>
        <p className="font-medium text-foreground">{t("cashOnDelivery")}</p>
        <p className="text-muted-foreground">
          {details.recipientIsBuyer ? tPayment("buyerPays", { total }) : tPayment("recipientPays", { total })}
        </p>
      </section>
      ) : null}

      <p>
        <Link href="/checkout" className="relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
          {t("editDetails")}
          <PendingLinkIndicator />
        </Link>
      </p>
    </>
  );

  if (!split) {
    return (
      <div data-slot="order-summary" className="flex flex-col gap-8">
        {products}
        {recap}
        {children}
      </div>
    );
  }
  return (
    <div data-slot="order-summary" className="flex flex-col gap-10 lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-8">
        {recap}
        {children}
      </div>
      <div className="order-first w-full rounded-md border border-border bg-card p-6 lg:sticky lg:top-24 lg:order-none lg:w-96">
        {products}
      </div>
    </div>
  );
}
