import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import type { CartView } from "@/lib/cart/localize-cart";
import type { OrderTotals } from "@/lib/checkout/order-pricing";
import { DeliveryCharges } from "./delivery-charges";

type CheckoutCartListProps = {
  cart: Pick<CartView, "lines" | "totalMinor">;
  heading: string;
  headingId: string;
  /** Subtotal, delivery fee and total (specs/012-delivery-slots-fee FR-012). */
  totals: OrderTotals;
  /** The applied coupon, shown between the subtotal and the fee (specs/018-discount-coupons FR-010). */
  discount?: { code: string; amountMinor: number } | null;
};

/**
 * The products being ordered, compact (specs/007-checkout contracts/ui-checkout.md
 * "CheckoutCartList"). Prices and totals come from the server in minor units.
 */
export async function CheckoutCartList({ cart, heading, headingId, totals, discount = null }: CheckoutCartListProps) {
  const t = await getTranslations("checkout.cart");
  return (
    <section aria-labelledby={headingId} data-slot="checkout-cart" className="flex flex-col gap-4">
      <h2 id={headingId} className="font-display text-2xl text-foreground">
        {heading}
      </h2>
      <ul className="flex flex-col divide-y divide-border">
        {cart.lines.map((line) => (
          <li key={line.slug} data-slot="checkout-line" className="flex items-center gap-4 py-3">
            <div className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-sm bg-muted">
              {line.mainImage ? (
                <Image src={line.mainImage.path} alt={line.mainImage.alt} fill sizes="56px" className="object-cover" />
              ) : null}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-display text-foreground">{line.name}</span>
              <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                <span>{t("quantity", { count: line.quantity })}</span>
                <Price amountMinor={line.unitPriceMinor} />
              </span>
            </div>
            <Price amountMinor={line.lineTotalMinor} className="text-foreground" />
          </li>
        ))}
      </ul>
      <DeliveryCharges totals={totals} discount={discount} totalSlot="checkout-total" />
    </section>
  );
}
