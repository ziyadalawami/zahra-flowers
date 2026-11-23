import "server-only";
import type { DeliverySlotKey } from "../../../generated/prisma/client";
import { prisma } from "@/lib/db";
import { isoDateToUtcDate, type IsoDate } from "@/lib/checkout/delivery-date";
import { parseSlotParam, type SlotParam } from "@/lib/checkout/delivery-slots";
import { ORDER_SELECT } from "@/lib/checkout/order-store";
import { applyStatusChange, StockShortError } from "@/lib/checkout/order-status-store";
import type { OrderStatusValue, StockEffect } from "@/lib/checkout/order-status";
import { ORDERS_PER_PAGE } from "./order-status-rules";

/**
 * Orders as the admin panel reads and changes them (specs/008-admin-panel FR-018–FR-022,
 * research R12, R13). Not scoped to a user: only call it after `requireAdmin` or
 * `authorizeAdminAction`.
 */

export type AdminOrderListInput = {
  status?: OrderStatusValue;
  /** A normalized order number (`normalizeOrderNumberInput`), or undefined for all. */
  number?: string;
  page: number;
  /** Delivery date (specs/012-delivery-slots-fee FR-023). */
  date?: IsoDate;
  /** A slot, or `none` for orders without one. */
  slot?: SlotParam | "none";
  /** Payment status (specs/015-card-payments FR-021). */
  payment?: "paid" | "unpaid" | "failed";
  /** A normalized coupon code; cancelled orders are included (specs/018-discount-coupons FR-019a). */
  coupon?: string;
  /** One customer's orders, for the customer page (specs/019-admin-customers-formatting R4). */
  userId?: string;
};

const PAYMENT_FILTER = { paid: "PAID", unpaid: "UNPAID", failed: "FAILED" } as const;

/** Every order, newest first, 25 per page (FR-018). A page past the end shows the last one. */
export async function listAdminOrders({ status, number, page, date, slot, payment, coupon, userId }: AdminOrderListInput) {
  const where = {
    ...(status ? { status } : {}),
    ...(number ? { orderNumber: number } : {}),
    ...(date ? { deliveryDate: isoDateToUtcDate(date) } : {}),
    ...(slot ? { deliverySlot: slot === "none" ? null : parseSlotParam(slot) } : {}),
    ...(payment ? { paymentStatus: PAYMENT_FILTER[payment] } : {}),
    ...(coupon ? { couponCode: coupon } : {}),
    ...(userId ? { userId } : {}),
  };
  const total = await prisma.order.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / ORDERS_PER_PAGE));
  const current = Math.min(page, pageCount);
  const rows = await prisma.order.findMany({
    where,
    orderBy: [{ placedAt: "desc" }, { id: "desc" }],
    skip: (current - 1) * ORDERS_PER_PAGE,
    take: ORDERS_PER_PAGE,
    select: {
      id: true,
      orderNumber: true,
      placedAt: true,
      deliveryDate: true,
      deliverySlot: true,
      slotStartMinute: true,
      slotEndMinute: true,
      recipientName: true,
      totalMinor: true,
      currency: true,
      status: true,
      paymentMethod: true,
      paymentStatus: true,
      refundState: true,
      discountMinor: true,
      couponCode: true,
    },
  });
  return { rows, page: current, pageCount, total };
}

export type AdminOrderRow = Awaited<ReturnType<typeof listAdminOrders>>["rows"][number];

/**
 * One order with everything stored with it (007 FR-023), the account that placed it, and its
 * status history, newest first (FR-019, FR-022). Null for an unknown number.
 */
export async function readAdminOrder(orderNumber: string) {
  return prisma.order.findUnique({
    where: { orderNumber },
    select: {
      ...ORDER_SELECT,
      id: true,
      // The id links the name to the customer page (specs/019-admin-customers-formatting FR-013).
      user: { select: { id: true, name: true, email: true } },
      // Every attempt, newest first, for the payment panel (specs/015-card-payments contracts/ui.md);
      // replaces ORDER_SELECT's latest-decline-only read.
      paymentAttempts: {
        orderBy: { createdAt: "desc" },
        select: { id: true, createdAt: true, status: true, failureCode: true, amountMinor: true, currency: true },
      },
      statusChanges: {
        orderBy: { changedAt: "desc" },
        select: { id: true, fromStatus: true, toStatus: true, changedAt: true, actor: true, changedBy: { select: { name: true } } },
      },
    },
  });
}

export type AdminOrderDetailRow = NonNullable<Awaited<ReturnType<typeof readAdminOrder>>>;

/** Paid-then-cancelled orders still waiting for a refund by hand (specs/015-card-payments FR-022). */
export async function countRefundsNeeded(): Promise<number> {
  return prisma.order.count({ where: { refundState: "NEEDED" } });
}

/**
 * Marks a refund made by hand (FR-022, research R12): only while one is needed, so a second click
 * or another admin's save changes nothing (`stale`).
 */
export async function markOrderRefunded(orderId: string, now: Date): Promise<"success" | "stale"> {
  const { count } = await prisma.order.updateMany({
    where: { id: orderId, refundState: "NEEDED" },
    data: { refundState: "REFUNDED", refundedAt: now },
  });
  return count === 1 ? "success" : "stale";
}

export type ChangeOrderStatusResult =
  | {
      result: "success";
      orderNumber: string;
      stockEffect: StockEffect;
      /** A product sold out or came back: the shop's cached listings need refreshing (research R10). */
      availabilityChanged: boolean;
      productIds: string[];
      /** When the change was recorded, for the customer's email (specs/014-order-emails). */
      changedAt: Date;
    }
  | { result: "stale"; currentStatus: OrderStatusValue; orderNumber: string }
  /** Restoring a cancelled order needs more stock than there is: nothing changed (FR-018). */
  | { result: "stockShort"; products: { id: string; nameEn: string; nameAr: string }[] }
  | { result: "notFound" };

/**
 * Changes the status only if it is still the one the admin saw, and records the change, in one
 * transaction (research R13). A count of 0 means someone else (another admin, or the customer
 * cancelling: specs/013-order-tracking-cancel) changed it first: nothing is written and the
 * current status comes back.
 *
 * The guarded write and the stock move are shared with the customer's cancellation
 * (`applyStatusChange`, specs/013 research R4; stock rules in specs/011-product-inventory R7).
 */
export async function changeOrderStatus({
  orderId,
  expectedStatus,
  newStatus,
  adminId,
}: {
  orderId: string;
  expectedStatus: OrderStatusValue;
  newStatus: OrderStatusValue;
  adminId: string;
}): Promise<ChangeOrderStatusResult> {
  try {
    return await prisma.$transaction(async (tx): Promise<ChangeOrderStatusResult> => {
      const order = await tx.order.findUnique({ where: { id: orderId }, select: { orderNumber: true } });
      if (!order) return { result: "notFound" };
      const applied = await applyStatusChange(tx, {
        orderId,
        from: expectedStatus,
        to: newStatus,
        actor: "STAFF",
        changedById: adminId,
      });
      if (applied.result === "stale") {
        const current = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true } });
        return { result: "stale", currentStatus: current.status, orderNumber: order.orderNumber };
      }
      return {
        result: "success",
        orderNumber: order.orderNumber,
        stockEffect: applied.stockEffect,
        availabilityChanged: applied.availabilityChanged,
        productIds: applied.productIds,
        changedAt: applied.changedAt,
      };
    });
  } catch (error) {
    if (!(error instanceof StockShortError)) throw error;
    const products = await prisma.product.findMany({
      where: { id: { in: error.productIds } },
      select: { id: true, nameEn: true, nameAr: true },
      orderBy: { id: "asc" },
    });
    return { result: "stockShort", products };
  }
}

/**
 * The order's number, status, whether its units are out of stock and its delivery date and slot,
 * for the confirmation step.
 */
export async function readOrderStatus(orderId: string) {
  return prisma.order.findUnique({
    where: { id: orderId },
    select: {
      orderNumber: true,
      status: true,
      stockHeld: true,
      deliveryDate: true,
      deliverySlot: true,
      // For the payment warnings of the confirm step (specs/015-card-payments FR-017a, FR-024).
      paymentMethod: true,
      paymentStatus: true,
      refundState: true,
      totalMinor: true,
      currency: true,
      // For the coupon restore warning (specs/018-discount-coupons research R12).
      userId: true,
      couponId: true,
      couponCode: true,
    },
  });
}

/**
 * A slot's capacity and its non-cancelled orders on a date, leaving one order out (the one being
 * restored), for the over-capacity warning (specs/012-delivery-slots-fee FR-022).
 */
export async function readSlotLoad({
  deliveryDate,
  slot,
  excludeOrderId,
}: {
  deliveryDate: Date;
  slot: DeliverySlotKey;
  excludeOrderId: string;
}): Promise<{ booked: number; capacity: number }> {
  const [booked, row] = await Promise.all([
    prisma.order.count({
      where: { deliveryDate, deliverySlot: slot, status: { not: "CANCELLED" }, id: { not: excludeOrderId } },
    }),
    prisma.deliverySlot.findUnique({ where: { key: slot }, select: { capacity: true } }),
  ]);
  return { booked, capacity: row?.capacity ?? 0 };
}
