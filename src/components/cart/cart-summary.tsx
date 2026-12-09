import { getTranslations } from "next-intl/server";
import { DeliveryCharges } from "@/components/checkout/delivery-charges";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { OrderTotals } from "@/lib/checkout/order-pricing";

/**
 * The cart's item count, subtotal, delivery fee and total (specs/006-shopping-cart FR-008,
 * contracts/ui-cart.md "CartSummary"; specs/012-delivery-slots-fee FR-012). The amounts come from
 * `orderTotals` on the server in minor units, with the current fee. The Checkout button leads to
 * specs/007-checkout (FR-003); there are no tax or discount rows.
 */
export async function CartSummary({
  totalQuantity,
  totals,
  needsAttention = false,
}: {
  totalQuantity: number;
  totals: OrderTotals;
  /** A line is short or out of stock: checkout waits (specs/011-product-inventory FR-012). */
  needsAttention?: boolean;
}) {
  const t = await getTranslations("cart.summary");
  return (
    <section
      data-slot="cart-summary"
      aria-labelledby="cart-summary-title"
      className="flex flex-col gap-4 rounded-md border border-border bg-card p-6 lg:sticky lg:top-[calc(6rem+var(--offline-notice-height,0px))]"
    >
      <h2 id="cart-summary-title" className="font-display text-2xl text-foreground">
        {t("title")}
      </h2>
      <p data-slot="cart-summary-items" className="text-muted-foreground">
        {t("items", { count: totalQuantity })}
      </p>
      <DeliveryCharges totals={totals} totalSlot="cart-total" />
      {needsAttention ? (
        <>
          <Alert variant="warning" data-slot="cart-needs-attention">
            <AlertDescription id="cart-needs-attention">{t("needsAttention")}</AlertDescription>
          </Alert>
          {/* Not a link: there is nowhere to go until the lines are fixed. */}
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled
            aria-disabled="true"
            aria-describedby="cart-needs-attention"
            data-slot="cart-checkout-unavailable"
          >
            {t("checkoutUnavailable")}
          </Button>
        </>
      ) : (
        <Button asChild size="lg" className="w-full">
          <Link href="/checkout" data-slot="cart-checkout" className="relative">
            {t("checkout")}
            <PendingLinkIndicator />
          </Link>
        </Button>
      )}
    </section>
  );
}
