import "server-only";
import { prisma } from "@/lib/db";
import { ORDER_SELECT } from "@/lib/checkout/order-store";
import { ORDERS_PER_PAGE, type OrderStatusValue } from "./order-status-rules";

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
};

/** Every order, newest first, 25 per page (FR-018). A page past the end shows the last one. */
export async function listAdminOrders({ status, number, page }: AdminOrderListInput) {
  const where = { ...(status ? { status } : {}), ...(number ? { orderNumber: number } : {}) };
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
  | { result: "success"; orderNumber: string }
  | { result: "stale"; currentStatus: OrderStatusValue; orderNumber: string }
  | { result: "notFound" };

/**
 * Changes the status only if it is still the one the admin saw, and records the change, in one
 * transaction (research R13). A count of 0 means another admin changed it first: nothing is
 * written and the current status comes back.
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
  return prisma.$transaction(async (tx): Promise<ChangeOrderStatusResult> => {
    const { count } = await tx.order.updateMany({
      where: { id: orderId, status: expectedStatus },
      data: { status: newStatus },
    });
    const order = await tx.order.findUnique({ where: { id: orderId }, select: { status: true, orderNumber: true } });
    if (!order) return { result: "notFound" };
    if (count === 0) return { result: "stale", currentStatus: order.status, orderNumber: order.orderNumber };
    await tx.orderStatusChange.create({
      data: { orderId, fromStatus: expectedStatus, toStatus: newStatus, changedById: adminId },
    });
    return { result: "success", orderNumber: order.orderNumber };
  });
}

/** The order's id, number and status, for the confirmation step. */
export async function readOrderStatus(orderId: string) {
  return prisma.order.findUnique({ where: { id: orderId }, select: { orderNumber: true, status: true } });
}
