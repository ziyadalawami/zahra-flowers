import { getFormatter, getTranslations } from "next-intl/server";
import { formatStorePrice } from "@/lib/money";
import type { OrderDiscountView } from "@/lib/checkout/localize-order";
import { cn } from "@/lib/utils";

/**
 * "Coupon SPRING15 · −18.00" under an order's total in lists (specs/018-discount-coupons FR-016,
 * contracts/routes.md "Order views and emails"). Renders nothing for orders without a coupon.
 */
export async function CouponLine({
  discount,
  currency,
  className,
}: {
  discount: OrderDiscountView | null;
  currency: string;
  className?: string;
}) {
  if (!discount) return null;
  const t = await getTranslations("orders");
  const format = await getFormatter();
  return (
    <span data-slot="order-coupon-line" className={cn("text-sm text-success", className)}>
      {t.rich("couponLine", {
        code: () => <bdi dir="ltr">{discount.code}</bdi>,
        amount: formatStorePrice(format, discount.amountMinor, currency),
      })}
    </span>
  );
}
