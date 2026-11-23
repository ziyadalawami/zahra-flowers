"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { getFormatter } from "next-intl/server";
import { after } from "next/server";
import { authorizeAdminAction } from "@/lib/admin/access";
import { withAdminNonce, type AdminActionState } from "@/lib/admin/action-state";
import { logAdminEvent } from "@/lib/admin/log";
import { changeOrderStatus, markOrderRefunded, readOrderStatus, readSlotLoad } from "@/lib/admin/order-admin-store";
import {
  couponRestoreWarning,
  orderStatusInputSchema,
  slotOverflowOnRestore,
  type CouponRestoreReason,
} from "@/lib/admin/order-status-rules";
import { countCouponUses, findCouponById, storeToday } from "@/lib/coupons/coupon-store";
import { logOrderEmailEvent } from "@/lib/checkout/log";
import { sendOrderStatusEmail } from "@/lib/checkout/order-email";
import { cancelStockNote, type OrderStatusValue, type StockNote } from "@/lib/checkout/order-status";
import { revalidateCatalog } from "@/lib/admin/revalidate-catalog";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import { parseOrderNumberParam } from "@/lib/checkout/order-rules";
import { formatStorePrice } from "@/lib/money";
import { restoreAsCash } from "@/lib/payments/payment-rules";
import { closeSessionsAfterCancel } from "@/lib/payments/payment-store";

export type OrderStatusActionData = {
  /** The status the admin chose, for the confirmation step. */
  newStatus?: string;
  /** The order's status now (after a success or a stale attempt). */
  currentStatus?: string;
  /**
   * The confirmation's stock sentence (specs/011-product-inventory contracts/ui-stock.md "Order
   * status confirmation"); absent when the stock doesn't change.
   */
  stockNote?: StockNote;
  /** A refused restore: the products that are short, in the page's language. */
  stockShortProducts?: string;
  /**
   * Restoring puts the order's slot over capacity: allowed, but the confirm step warns
   * (specs/012-delivery-slots-fee FR-022). `booked` excludes this order.
   */
  slotOverCapacity?: { booked: number; capacity: number };
  /** After a success: whether the customer is being emailed (specs/014-order-emails FR-005a). */
  emailed?: boolean;
  /** Moving an unpaid card order on: it hasn't been paid online (specs/015-card-payments FR-024). */
  unpaidCardWarning?: boolean;
  /** Restoring a card order that holds no money makes it cash on delivery, for this total (FR-017a). */
  restoreAsCashTotal?: string;
  /** Restoring brings back a coupon use it can no longer give (specs/018-discount-coupons R12). */
  couponRestore?: { code: string; reason: CouponRestoreReason };
};

const FULFILMENT_STATUSES: ReadonlySet<OrderStatusValue> = new Set(["PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);

type State = AdminActionState<OrderStatusActionData>;

function fieldText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Changes an order's status in two steps (specs/008-admin-panel FR-020, FR-022, research R11,
 * R13): `review` only asks for confirmation; `confirm` runs the guarded update and records who
 * changed it. Passed straight to `useActionState`, so it works without JavaScript.
 */
export async function changeOrderStatusAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const orderNumber = parseOrderNumberParam(fieldText(formData, "orderNumber"));
  const returnPath = orderNumber ? `/admin/orders/${orderNumber}` : "/admin/orders";

  const auth = await authorizeAdminAction(locale, returnPath);
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const parsed = orderStatusInputSchema.safeParse({
    orderId: fieldText(formData, "orderId"),
    expectedStatus: fieldText(formData, "expectedStatus"),
    newStatus: fieldText(formData, "newStatus"),
    intent: fieldText(formData, "intent"),
    notifyCustomer: formData.get("notifyCustomer") ?? undefined,
  });
  if (!parsed.success) {
    const sameStatus = parsed.error.issues.some((issue) => issue.message === "statusUnchanged");
    return withAdminNonce(
      sameStatus ? { status: "unchanged" } : { status: "invalid", fieldErrors: { newStatus: "chooseStatus" } },
    );
  }
  const input = parsed.data;

  try {
    if (input.intent === "review") {
      const order = await readOrderStatus(input.orderId);
      if (!order) return withAdminNonce({ status: "deleted" });
      if (order.status !== input.expectedStatus) {
        return withAdminNonce({ status: "stale", data: { currentStatus: order.status } });
      }
      // specs/011-product-inventory R7; specs/013-order-tracking-cancel FR-019.
      const stockNote = cancelStockNote({ from: order.status, to: input.newStatus, stockHeld: order.stockHeld });
      const overCapacity = await slotOverCapacity(input.orderId, order, input.newStatus);
      const couponRestore = await couponRestoreFor(order, input.newStatus);
      // specs/015-card-payments research R12, R16.
      const asCash = restoreAsCash({ ...order, from: order.status, to: input.newStatus });
      const unpaidCard =
        !asCash &&
        order.paymentMethod === "CARD" &&
        order.paymentStatus !== "PAID" &&
        FULFILMENT_STATUSES.has(input.newStatus);
      const restoreAsCashTotal = asCash
        ? formatStorePrice(await getFormatter({ locale }), order.totalMinor, order.currency)
        : null;
      return withAdminNonce({
        status: "confirm",
        data: {
          newStatus: input.newStatus,
          ...(stockNote ? { stockNote } : {}),
          ...(overCapacity ? { slotOverCapacity: overCapacity } : {}),
          ...(unpaidCard ? { unpaidCardWarning: true } : {}),
          ...(restoreAsCashTotal ? { restoreAsCashTotal } : {}),
          ...(couponRestore ? { couponRestore } : {}),
        },
      });
    }

    // Read before the change, so the count leaves this order out either way (FR-022: no refusal).
    const before = await readOrderStatus(input.orderId);
    const overCapacity = before ? await slotOverCapacity(input.orderId, before, input.newStatus) : null;
    const result = await changeOrderStatus({ ...input, adminId: auth.adminId });
    if (result.result === "notFound") return withAdminNonce({ status: "deleted" });
    if (result.result === "stale") {
      logAdminEvent("order status stale", "failure", {
        adminId: auth.adminId,
        orderId: input.orderId,
        orderNumber: result.orderNumber,
        from: input.expectedStatus,
        to: input.newStatus,
      });
      refresh();
      return withAdminNonce({ status: "stale", data: { currentStatus: result.currentStatus } });
    }
    if (result.result === "stockShort") {
      logAdminEvent("stock short on restore", "failure", {
        adminId: auth.adminId,
        orderId: input.orderId,
        productIds: result.products.map((product) => product.id),
      });
      const names = result.products.map((product) => (locale === "ar" ? product.nameAr : product.nameEn));
      return withAdminNonce({
        status: "error",
        data: { stockShortProducts: new Intl.ListFormat(locale, { type: "conjunction" }).format(names) },
      });
    }
    if (result.stockEffect !== "none") {
      logAdminEvent(result.stockEffect === "release" ? "stock released" : "stock retaken", "success", {
        adminId: auth.adminId,
        orderId: input.orderId,
        productIds: result.productIds,
      });
    }
    if (overCapacity) {
      logAdminEvent("order restored over capacity", "success", { adminId: auth.adminId, orderId: input.orderId });
    }
    logAdminEvent("order status changed", "success", {
      adminId: auth.adminId,
      orderId: input.orderId,
      orderNumber: result.orderNumber,
      from: input.expectedStatus,
      to: input.newStatus,
    });
    // A cancelled order stops counting towards "Most popular" (specs/010-product-extras R8).
    updateTag("popularity");
    // A product that sold out or came back changes the shop's labels (specs/011-product-inventory R10).
    if (result.availabilityChanged) revalidateCatalog();
    // Customer order pages are dynamic and read the row, so only this page needs refreshing.
    // The customer's email goes once the response is sent, so the change never waits for it
    // (specs/014-order-emails FR-005, FR-021, research R1). Staff may skip it (FR-005a).
    if (input.newStatus === "CANCELLED") {
      // An unpaid card order can't be paid any more (specs/015-card-payments research R10).
      const cancelledId = input.orderId;
      after(() => closeSessionsAfterCancel(cancelledId));
    }
    const emailed = input.notifyCustomer === "1";
    if (emailed) {
      const { orderId, expectedStatus: from, newStatus: to } = input;
      const changedAt = result.changedAt;
      after(() => sendOrderStatusEmail({ orderId, from, to, actor: "STAFF", changedAt }));
    } else {
      logOrderEmailEvent("order email skipped", {
        orderId: input.orderId,
        orderNumber: result.orderNumber,
        type: "orderStatus",
        status: input.newStatus,
      });
    }
    refresh();
    return withAdminNonce({ status: "success", data: { currentStatus: input.newStatus, emailed } });
  } catch (error) {
    logAdminEvent("unexpected error", "failure", {
      adminId: auth.adminId,
      orderId: input.orderId,
      reason: `changeOrderStatus:${describeError(error)}`,
    });
    return withAdminNonce({ status: "error" });
  }
}

/**
 * The coupon warning for restoring a cancelled order (specs/018-discount-coupons research R12).
 * Uses are counted with `now`, so overdue unpaid card orders don't count (R2). Never refuses.
 */
async function couponRestoreFor(
  order: { status: OrderStatusValue; userId: string; couponId: string | null; couponCode: string | null },
  to: OrderStatusValue,
): Promise<{ code: string; reason: CouponRestoreReason } | null> {
  if (order.status !== "CANCELLED" || to === "CANCELLED" || !order.couponId || !order.couponCode) return null;
  const now = new Date();
  const coupon = await findCouponById(order.couponId);
  if (!coupon) return null;
  const uses = await countCouponUses({ couponId: coupon.id, userId: order.userId, now });
  const reason = couponRestoreWarning({ from: order.status, to, coupon, ...uses, today: storeToday(now) });
  return reason ? { code: order.couponCode, reason } : null;
}

/** The slot's load when this change restores the order into a full slot, otherwise null. */
async function slotOverCapacity(
  orderId: string,
  order: { status: OrderStatusValue; deliveryDate: Date; deliverySlot: Parameters<typeof readSlotLoad>[0]["slot"] | null },
  to: OrderStatusValue,
): Promise<{ booked: number; capacity: number } | null> {
  if (!order.deliverySlot || order.status !== "CANCELLED" || to === "CANCELLED") return null;
  const load = await readSlotLoad({ deliveryDate: order.deliveryDate, slot: order.deliverySlot, excludeOrderId: orderId });
  return slotOverflowOnRestore({ from: order.status, to, hasSlot: true, ...load }) ? load : null;
}

const markRefundedSchema = z.object({ orderId: z.string().min(1).max(64), intent: z.enum(["review", "confirm"]) });

/**
 * "Mark as refunded" on a paid order that was cancelled (specs/015-card-payments FR-022,
 * research R12): `review` asks, `confirm` records the refund made by hand. Only while one is
 * needed, so a repeat or another admin's save is `stale` and changes nothing.
 */
export async function markRefundedAction(_previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const orderNumber = parseOrderNumberParam(fieldText(formData, "orderNumber"));
  const auth = await authorizeAdminAction(locale, orderNumber ? `/admin/orders/${orderNumber}` : "/admin/orders");
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const parsed = markRefundedSchema.safeParse({ orderId: fieldText(formData, "orderId"), intent: fieldText(formData, "intent") });
  if (!parsed.success) return withAdminNonce({ status: "error" });
  if (parsed.data.intent === "review") return withAdminNonce({ status: "confirm" });

  try {
    const result = await markOrderRefunded(parsed.data.orderId, new Date());
    if (result === "success") {
      logAdminEvent("payment refund recorded", "success", { adminId: auth.adminId, orderId: parsed.data.orderId });
      refresh();
    }
    return withAdminNonce({ status: result });
  } catch (error) {
    logAdminEvent("unexpected error", "failure", { adminId: auth.adminId, orderId: parsed.data.orderId, reason: describeError(error) });
    return withAdminNonce({ status: "error" });
  }
}
