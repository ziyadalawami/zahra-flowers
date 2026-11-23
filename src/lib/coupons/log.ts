/**
 * One-line JSON coupon logs (specs/018-discount-coupons FR-026). The parameter type only allows
 * ids, coupon codes and reason keys: never names, addresses or payment details.
 */

export type CouponEvent =
  | "coupon applied"
  | "coupon removed"
  | "coupon refused"
  | "coupon attempts limited"
  | "coupon changed at placement"
  | "unexpected error";

type CouponLogDetails = {
  userId?: string;
  couponId?: string;
  /** The normalized code (never free text typed by the customer). */
  code?: string;
  /** A reason key such as `usedUp`, or `describeError` output. */
  reason?: string;
};

export function logCouponEvent(event: CouponEvent, details: CouponLogDetails = {}): void {
  const line = JSON.stringify({ scope: "coupon", event, ...details });
  if (event === "coupon applied" || event === "coupon removed") {
    console.info(line);
  } else {
    console.warn(line);
  }
}
