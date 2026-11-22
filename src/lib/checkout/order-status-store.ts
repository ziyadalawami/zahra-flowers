import "server-only";
import { prisma } from "@/lib/db";
import { releaseStock, takeStock } from "@/lib/catalog/stock-store";
import {
  cashPaymentStatusAfter,
  refundStateAfter,
  restoreAsCash,
  type PaymentMethodValue,
  type PaymentStatusValue,
  type RefundStateValue,
} from "@/lib/payments/payment-rules";
import {
  stockEffect,
  stockHeldAfter,
  type OrderStatusValue,
  type StatusChangeActorValue,
  type StockEffect,
} from "./order-status";

/**
 * Order status writes shared by the admin panel and the customer's own cancellation
 * (specs/013-order-tracking-cancel research R4). Server-only.
 */

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Thrown inside the transaction so the status update rolls back with it. */
export class StockShortError extends Error {
  constructor(readonly productIds: string[]) {
    super("stock short");
  }
}

export type AppliedStatusChange =
  | { result: "stale" }
  | {
      result: "success";
      stockEffect: StockEffect;
      /** Products that sold out or came back on sale, so the shop's labels need refreshing. */
      availabilityChanged: boolean;
      productIds: string[];
      /** When the change was recorded, as the timeline shows it (specs/014-order-emails). */
      changedAt: Date;
      /** The order's payment after the change (specs/015-card-payments research R8, R12). */
      payment: { method: PaymentMethodValue; status: PaymentStatusValue; refundState: RefundStateValue };
    };

/**
 * Changes an order's status only if it is still `from` (and, for a customer, still theirs), moves
 * stock, and records who made the change, all in the caller's transaction.
 *
 * The status in the `WHERE` is both the check and the lock: when staff and the customer change the
 * same order at the same moment, the second update waits for the first to commit, re-checks its
 * `WHERE` and matches nothing, so exactly one change happens (SC-002). Stock follows `stockEffect`
 * (data-model §4); lines whose product was deleted are skipped. A restore with too little stock
 * throws `StockShortError`.
 */
export async function applyStatusChange(
  tx: Tx,
  {
    orderId,
    from,
    to,
    actor,
    changedById,
    scope,
  }: {
    orderId: string;
    from: OrderStatusValue;
    to: OrderStatusValue;
    actor: StatusChangeActorValue;
    /** The admin or the customer; null for SYSTEM (specs/015-card-payments). */
    changedById: string | null;
    scope?: { userId: string };
  },
): Promise<AppliedStatusChange> {
  const { count } = await tx.order.updateMany({
    where: { id: orderId, status: from, ...(scope ? { userId: scope.userId } : {}) },
    data: { status: to },
  });
  if (count === 0) return { result: "stale" };

  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: {
      stockHeld: true,
      paymentMethod: true,
      paymentStatus: true,
      refundState: true,
      items: { select: { productId: true, quantity: true } },
    },
  });
  const transition = { from, to, stockHeld: order.stockHeld };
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

  const recorded = await tx.orderStatusChange.create({
    data: { orderId, fromStatus: from, toStatus: to, actor, changedById },
    select: { changedAt: true },
  });
  const payment = await applyPaymentSideEffects(tx, orderId, { from, to, order, changedAt: recorded.changedAt });
  return {
    result: "success",
    changedAt: recorded.changedAt,
    payment,
    stockEffect: effect,
    availabilityChanged: changed.length > 0,
    productIds: lines.map((line) => line.productId),
  };
}

/**
 * What a status change means for the payment, in the same transaction (specs/015-card-payments):
 * a cash order is paid exactly while Delivered (research R8); a paid card order that is cancelled
 * needs a refund, and restoring one clears it (R12); restoring a card order that holds no money
 * makes it a cash-on-delivery order, so the expiry can't cancel it again (FR-017a).
 */
async function applyPaymentSideEffects(
  tx: Tx,
  orderId: string,
  {
    from,
    to,
    order,
    changedAt,
  }: {
    from: OrderStatusValue;
    to: OrderStatusValue;
    order: { paymentMethod: PaymentMethodValue; paymentStatus: PaymentStatusValue; refundState: RefundStateValue };
    changedAt: Date;
  },
): Promise<{ method: PaymentMethodValue; status: PaymentStatusValue; refundState: RefundStateValue }> {
  const current = { method: order.paymentMethod, status: order.paymentStatus, refundState: order.refundState };

  if (order.paymentMethod === "CASH_ON_DELIVERY") {
    const status = cashPaymentStatusAfter(from, to);
    if (status === null || status === order.paymentStatus) return current;
    await tx.order.update({
      where: { id: orderId },
      data: { paymentStatus: status, paidAt: status === "PAID" ? changedAt : null },
    });
    return { ...current, status };
  }

  if (restoreAsCash({ ...order, from, to })) {
    // A restored cash order may be Delivered straight away; the cash rule then applies.
    const status = cashPaymentStatusAfter("CANCELLED", to) ?? "UNPAID";
    await tx.order.update({
      where: { id: orderId },
      data: {
        paymentMethod: "CASH_ON_DELIVERY",
        paymentStatus: status,
        paidAt: status === "PAID" ? changedAt : null,
        paymentReference: null,
        paymentDeadline: null,
        refundState: "NONE",
        refundedAt: null,
      },
    });
    return { method: "CASH_ON_DELIVERY", status, refundState: "NONE" };
  }

  const refundState = refundStateAfter({ ...order, from, to });
  if (refundState === order.refundState) return current;
  await tx.order.update({ where: { id: orderId }, data: { refundState } });
  return { ...current, refundState };
}

export type CustomerCancelResult =
  | { result: "cancelled"; orderId: string; restocked: boolean; productIds: string[]; changedAt: Date }
  | { result: "alreadyCancelled" }
  | { result: "notCancellable"; currentStatus: OrderStatusValue }
  | { result: "notFound" };

/**
 * The customer cancels their own Pending order (FR-014–FR-016, FR-018, data-model §7): one
 * transaction, scoped to the user in the same `WHERE` as the status. An unknown number and someone
 * else's order are both `notFound`.
 */
export async function cancelOrderByCustomer({
  userId,
  orderNumber,
}: {
  userId: string;
  orderNumber: string;
}): Promise<CustomerCancelResult> {
  return prisma.$transaction(async (tx): Promise<CustomerCancelResult> => {
    const order = await tx.order.findFirst({ where: { orderNumber, userId }, select: { id: true } });
    if (!order) return { result: "notFound" };

    const applied = await applyStatusChange(tx, {
      orderId: order.id,
      from: "PENDING",
      to: "CANCELLED",
      actor: "CUSTOMER",
      changedById: userId,
      scope: { userId },
    });
    if (applied.result === "success") {
      return {
        result: "cancelled",
        orderId: order.id,
        restocked: applied.availabilityChanged,
        productIds: applied.productIds,
        changedAt: applied.changedAt,
      };
    }

    const current = await tx.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true } });
    return current.status === "CANCELLED"
      ? { result: "alreadyCancelled" }
      : { result: "notCancellable", currentStatus: current.status };
  });
}
