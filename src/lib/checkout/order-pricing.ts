import { cartTotalMinor } from "@/lib/cart/cart-rules";

/**
 * The one place an order's amounts are calculated (specs/012-delivery-slots-fee FR-013, FR-016,
 * research R6; constitution V "price calculation isolated in one place", VIII integer amounts).
 * The cart summary, the review page, the cash confirmation and `placeOrder` all call it, so later
 * charges or discounts plug in here. Pure: no Next or Prisma imports.
 */

export type OrderTotals = {
  /** Sum of unit price × quantity. */
  subtotalMinor: number;
  deliveryFeeMinor: number;
  /** Subtotal + delivery fee: what the recipient pays in cash. */
  totalMinor: number;
};

export function orderTotals({
  lines,
  deliveryFeeMinor,
}: {
  lines: readonly { unitPriceMinor: number; quantity: number }[];
  deliveryFeeMinor: number;
}): OrderTotals {
  if (!Number.isSafeInteger(deliveryFeeMinor) || deliveryFeeMinor < 0) {
    throw new RangeError("The delivery fee must be a non-negative whole number of minor units");
  }
  const subtotalMinor = cartTotalMinor(lines);
  const totalMinor = subtotalMinor + deliveryFeeMinor;
  if (!Number.isSafeInteger(totalMinor)) throw new RangeError("The order total is too large");
  return { subtotalMinor, deliveryFeeMinor, totalMinor };
}
