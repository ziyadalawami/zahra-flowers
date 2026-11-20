/**
 * One-line JSON checkout logs (specs/007-checkout research R12, FR-032). The parameter type only
 * allows ids and a reason key: never names, phone numbers, addresses or gift messages.
 */

export type CheckoutEvent =
  | "order placed"
  | "order refused"
  | "stock taken"
  | "stock short at placement"
  | "place order timing"
  | "unexpected error";

type CheckoutLogDetails = {
  userId?: string;
  orderId?: string;
  orderNumber?: string;
  /** Stock and timing details (specs/011-product-inventory research R12, tasks T060). */
  lineCount?: number;
  productIds?: string[];
  ms?: number;
  /** A reason key such as `pendingLimit`, or `describeError` output. */
  reason?: string;
};

export function logCheckoutEvent(event: CheckoutEvent, details: CheckoutLogDetails = {}): void {
  const line = JSON.stringify({ scope: "checkout", event, ...details });
  if (event === "order placed" || event === "stock taken" || event === "place order timing") {
    console.info(line);
  } else {
    console.warn(line);
  }
}
