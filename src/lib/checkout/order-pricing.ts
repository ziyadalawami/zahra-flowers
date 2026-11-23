import { cartTotalMinor } from "@/lib/cart/cart-rules";

/**
 * The one place an order's amounts are calculated (specs/012-delivery-slots-fee FR-013, FR-016,
 * research R6; constitution V "price calculation isolated in one place", VIII integer amounts).
 * The cart summary, the review page, the cash confirmation and `placeOrder` all call it. Coupon
 * discounts plug in here (specs/018-discount-coupons research R4): the discount comes off the
 * products subtotal only, never the delivery fee. Pure: no Next or Prisma imports.
 */

export type OrderTotals = {
  /** Sum of unit price × quantity. */
  subtotalMinor: number;
  /** The coupon discount, 0 … subtotal (0 without a coupon). */
  discountMinor: number;
  deliveryFeeMinor: number;
  /** Subtotal − discount + delivery fee: what is paid. */
  totalMinor: number;
};

export function orderTotals({
  lines,
  deliveryFeeMinor,
  discountMinor = 0,
}: {
  lines: readonly { unitPriceMinor: number; quantity: number }[];
  deliveryFeeMinor: number;
  discountMinor?: number;
}): OrderTotals {
  if (!Number.isSafeInteger(deliveryFeeMinor) || deliveryFeeMinor < 0) {
    throw new RangeError("The delivery fee must be a non-negative whole number of minor units");
  }
  const subtotalMinor = cartTotalMinor(lines);
  if (!Number.isSafeInteger(discountMinor) || discountMinor < 0 || discountMinor > subtotalMinor) {
    throw new RangeError("The discount must be a whole number of minor units between 0 and the subtotal");
  }
  const totalMinor = subtotalMinor - discountMinor + deliveryFeeMinor;
  if (!Number.isSafeInteger(totalMinor)) throw new RangeError("The order total is too large");
  return { subtotalMinor, discountMinor, deliveryFeeMinor, totalMinor };
}
