import "server-only";
import type { DeliverySlotKey } from "../../../generated/prisma/client";
import { prisma } from "@/lib/db";
import { isoDateToUtcDate, type IsoDate } from "@/lib/checkout/delivery-date";
import { parseSlotParam, type SlotParam } from "@/lib/checkout/delivery-slots";
import { ORDER_SELECT } from "@/lib/checkout/order-store";
import { releaseStock, takeStock } from "@/lib/catalog/stock-store";
import {
  ORDERS_PER_PAGE,
  stockEffect,
  stockHeldAfter,
  type OrderStatusValue,
  type StockEffect,
} from "./order-status-rules";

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
};

/** Every order, newest first, 25 per page (FR-018). A page past the end shows the last one. */
export async function listAdminOrders({ status, number, page, date, slot }: AdminOrderListInput) {
  const where = {
    ...(status ? { status } : {}),
    ...(number ? { orderNumber: number } : {}),
    ...(date ? { deliveryDate: isoDateToUtcDate(date) } : {}),
    ...(slot ? { deliverySlot: slot === "none" ? null : parseSlotParam(slot) } : {}),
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
      paymentMethod: true,
      user: { select: { name: true, email: true } },
      statusChanges: {
        orderBy: { changedAt: "desc" },
        select: { id: true, fromStatus: true, toStatus: true, changedAt: true, changedBy: { select: { name: true } } },
      },
    },
  });
}

export type AdminOrderDetailRow = NonNullable<Awaited<ReturnType<typeof readAdminOrder>>>;

export type ChangeOrderStatusResult =
  | {
      result: "success";
      orderNumber: string;
      stockEffect: StockEffect;
      /** A product sold out or came back: the shop's cached listings need refreshing (research R10). */
      availabilityChanged: boolean;
      productIds: string[];
    }
  | { result: "stale"; currentStatus: OrderStatusValue; orderNumber: string }
  /** Restoring a cancelled order needs more stock than there is: nothing changed (FR-018). */
  | { result: "stockShort"; products: { id: string; nameEn: string; nameAr: string }[] }
  | { result: "notFound" };

/** Thrown inside the transaction so the status update rolls back with it. */
class StockShortError extends Error {
  constructor(readonly productIds: string[]) {
    super("stock short");
  }
}

/**
 * Changes the status only if it is still the one the admin saw, and records the change, in one
 * transaction (research R13). A count of 0 means another admin changed it first: nothing is
 * written and the current status comes back.
 *
 * Stock moves in the same transaction (specs/011-product-inventory FR-016–FR-018, research R7):
 * cancelling a pending order returns its units, restoring a cancelled one takes them again (or
 * is refused when there are too few), and a delivered order's units never come back. Lines whose
 * product was deleted are skipped.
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
      const { count } = await tx.order.updateMany({
        where: { id: orderId, status: expectedStatus },
        data: { status: newStatus },
      });
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: { status: true, orderNumber: true, stockHeld: true, items: { select: { productId: true, quantity: true } } },
      });
      if (!order) return { result: "notFound" };
      if (count === 0) return { result: "stale", currentStatus: order.status, orderNumber: order.orderNumber };

      const transition = { from: expectedStatus, to: newStatus, stockHeld: order.stockHeld };
      const effect = stockEffect(transition);
      const lines = order.items.flatMap((item) =>
        item.productId ? [{ productId: item.productId, quantity: item.quantity }] : [],
      );
      let changed: string[] = [];
      if (effect === "take") {
        const taken = await takeStock(tx, lines);
        if (!taken.ok) throw new StockShortError(taken.productIds);
        changed = taken.soldOut;
      } else if (effect === "release") {
        changed = (await releaseStock(tx, lines)).restocked;
      }
      if (effect !== "none") {
        await tx.order.update({ where: { id: orderId }, data: { stockHeld: stockHeldAfter(transition) } });
      }

      await tx.orderStatusChange.create({
        data: { orderId, fromStatus: expectedStatus, toStatus: newStatus, changedById: adminId },
      });
      return {
        result: "success",
        orderNumber: order.orderNumber,
        stockEffect: effect,
        availabilityChanged: changed.length > 0,
        productIds: lines.map((line) => line.productId),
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
    select: { orderNumber: true, status: true, stockHeld: true, deliveryDate: true, deliverySlot: true },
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
