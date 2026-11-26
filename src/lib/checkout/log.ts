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
  | "slot unavailable at placement"
  | "delivery changed at placement"
  | "order cancelled by customer"
  | "order cancel refused"
  | "stock released"
  | "owner not found"
  | "unexpected error";

type CheckoutLogDetails = {
  userId?: string;
  /** The record a customer asked for that is missing or someone else's (specs/020 FR-035). */
  kind?: "order";
  orderId?: string;
  orderNumber?: string;
  /** Stock and timing details (specs/011-product-inventory research R12, tasks T060). */
  lineCount?: number;
  productIds?: string[];
  ms?: number;
  /** Delivery details (specs/012-delivery-slots-fee): a slot key and flags only. */
  slot?: string;
  feeChanged?: boolean;
  slotTimesChanged?: boolean;
  /** An order status (specs/013-order-tracking-cancel: why a cancellation was refused). */
  status?: string;
  /** A reason key such as `pendingLimit`, or `describeError` output. */
  reason?: string;
};

export function logCheckoutEvent(event: CheckoutEvent, details: CheckoutLogDetails = {}): void {
  const line = JSON.stringify({ scope: "checkout", event, ...details });
  if (
    event === "order placed" ||
    event === "stock taken" ||
    event === "place order timing" ||
    event === "order cancelled by customer" ||
    event === "stock released"
  ) {
    console.info(line);
  } else {
    console.warn(line);
  }
}

/** Order email outcomes (specs/014-order-emails research R13). */
export type OrderEmailEvent = "order email sent" | "order email failed" | "order email skipped";

type OrderEmailLogDetails = {
  orderId: string;
  orderNumber?: string;
  type: "orderConfirmation" | "orderStatus";
  /** The new status, for status emails. */
  status?: string;
  /** The error class and message for a failure, never the address (014 FR-023). */
  reason?: string;
};

export function logOrderEmailEvent(event: OrderEmailEvent, details: OrderEmailLogDetails): void {
  const line = JSON.stringify({ scope: "order-email", event, ...details });
  if (event === "order email failed") console.warn(line);
  else console.info(line);
}
