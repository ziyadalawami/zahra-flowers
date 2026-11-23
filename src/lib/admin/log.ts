import "server-only";

/**
 * One-line JSON logs for admin changes (specs/008-admin-panel FR-027, research R17). The fields
 * are ids, order numbers and statuses only: never names, emails, phones, addresses, gift
 * messages or product text.
 */

export type AdminEvent =
  | "product created"
  | "product updated"
  | "product deleted"
  | "category updated"
  | "occasion updated"
  | "photo uploaded"
  | "photo rejected"
  | "order status changed"
  | "order status stale"
  | "stock adjusted"
  | "stock released"
  | "stock retaken"
  | "stock short on restore"
  | "delivery settings saved"
  | "delivery settings stale"
  | "order restored over capacity"
  | "payment refund recorded"
  | "coupon created"
  | "coupon updated"
  | "coupon stale"
  | "coupon enabled"
  | "coupon disabled"
  | "access refused"
  | "unexpected error";

type AdminLogFields = {
  adminId?: string;
  productId?: string;
  categoryId?: string;
  occasionId?: string;
  /** specs/018-discount-coupons FR-026. */
  couponId?: string;
  orderId?: string;
  orderNumber?: string;
  fileId?: string;
  from?: string;
  to?: string;
  /** Stock events (specs/011-product-inventory research R12): integers and ids only. */
  delta?: number;
  newStock?: number;
  productIds?: string[];
  /** Delivery settings version (specs/012-delivery-slots-fee). */
  version?: number;
  /** A short code such as `photoTooSmall`, or an error's name; never free text. */
  reason?: string;
};

export function logAdminEvent(event: AdminEvent, outcome: "success" | "failure", fields: AdminLogFields = {}): void {
  const line = JSON.stringify({ scope: "admin", event, outcome, ...fields });
  if (outcome === "failure") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
