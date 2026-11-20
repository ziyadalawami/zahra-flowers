import { getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import type { OrderTotals } from "@/lib/checkout/order-pricing";
import { cn } from "@/lib/utils";

/**
 * Subtotal, delivery fee ("Free delivery" at 0) and total (specs/012-delivery-slots-fee FR-012,
 * contracts/ui-delivery.md "DeliveryCharges"). The amounts come from `orderTotals` before an order
 * is placed, and from the stored order afterwards (FR-013), never from the browser.
 */
export async function DeliveryCharges({
  totals,
  currency,
  totalSlot,
  className,
}: {
  totals: OrderTotals;
  /** A stored order's currency; omitted: the store currency. */
  currency?: string;
  /** `data-slot` of the total, kept from the single-total rows it replaces (e.g. `cart-total`). */
  totalSlot: string;
  className?: string;
}) {
  const t = await getTranslations("cart.summary");
  return (
    <dl data-slot="delivery-charges" className={cn("flex flex-col gap-2 border-t border-border pt-4", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-muted-foreground">{t("subtotal")}</dt>
        <dd data-slot="charges-subtotal" className="text-foreground">
          <Price amountMinor={totals.subtotalMinor} currency={currency} />
        </dd>
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-muted-foreground">{t("deliveryFee")}</dt>
        <dd data-slot="charges-delivery-fee" className="text-foreground">
          {totals.deliveryFeeMinor === 0 ? t("freeDelivery") : <Price amountMinor={totals.deliveryFeeMinor} currency={currency} />}
        </dd>
      </div>
      <div className="flex items-baseline justify-between gap-4 border-t border-border pt-3">
        <dt className="label-caps text-foreground">{t("total")}</dt>
        <dd data-slot={totalSlot} className="text-2xl text-foreground">
          <Price amountMinor={totals.totalMinor} currency={currency} />
        </dd>
      </div>
    </dl>
  );
}
