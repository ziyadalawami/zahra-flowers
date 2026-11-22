import "server-only";
import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { after } from "next/server";
import { sendOrderConfirmationEmail, sendOrderStatusEmail } from "@/lib/checkout/order-email";
import { applyStatusChange } from "@/lib/checkout/order-status-store";
import { prisma } from "@/lib/db";
import { getGateway } from "./gateway";
import { describeError, logPaymentEvent } from "./log";
import { EXPIRY_BATCH_SIZE, isPaymentOverdue, PAYMENT_EVENT_RETENTION_DAYS } from "./payment-rules";
import { closeLiveSessions } from "./payment-store";

/**
 * Cancels card orders that weren't paid in time (specs/015-card-payments FR-014, research R9).
 * Mainly run, opportunistically, by the pages and actions that read stock, slots or orders
 * (checkout, cart, order pages, the admin overview and orders list), so a lapsed hold is released
 * on the next visit. The cron route runs it once a day as a backstop (Vercel Hobby allows no more).
 * Server-only.
 */

export type ExpiryResult = { expired: number; paid: number; availabilityChanged: boolean };

/**
 * Where the sweep runs decides how caches are expired: `updateTag` only works in Server Actions,
 * `revalidateTag` only in route handlers and actions, and neither during a page render, where the
 * catalog's 300-second revalidation catches up instead.
 */
export type SweepContext = "action" | "route" | "render";

export async function expireOverduePayments(
  now: Date,
  filter: { orderId?: string; userId?: string } = {},
): Promise<ExpiryResult> {
  const due = await prisma.order.findMany({
    // The `orders_payment_due` partial index.
    where: {
      status: "PENDING",
      paymentMethod: "CARD",
      paymentStatus: { in: ["UNPAID", "FAILED"] },
      paymentDeadline: { lte: now },
      ...(filter.orderId ? { id: filter.orderId } : {}),
      ...(filter.userId ? { userId: filter.userId } : {}),
    },
    orderBy: { paymentDeadline: "asc" },
    take: EXPIRY_BATCH_SIZE,
    select: { id: true, orderNumber: true },
  });
  const result: ExpiryResult = { expired: 0, paid: 0, availabilityChanged: false };
  if (due.length === 0) return result;

  const gateway = await getGateway();
  for (const order of due) {
    try {
      // A session paid at the last moment wins over the expiry (spec Edge Cases).
      const closed = await closeLiveSessions(order.id, gateway);
      if (closed.paid) {
        result.paid += 1;
        if (closed.becamePaid) after(() => sendOrderConfirmationEmail(order.id));
        continue;
      }
      const cancelled = await prisma.$transaction(async (tx) => {
        // Parameterized raw SQL (constitution VI): the same row lock as payment events and switches.
        await tx.$queryRaw`SELECT "id" FROM "orders" WHERE "id" = ${order.id} FOR UPDATE`;
        const current = await tx.order.findUniqueOrThrow({
          where: { id: order.id },
          select: { status: true, paymentMethod: true, paymentStatus: true, paymentDeadline: true },
        });
        if (current.status !== "PENDING" || current.paymentMethod !== "CARD" || !isPaymentOverdue(current, now)) return null;
        const applied = await applyStatusChange(tx, {
          orderId: order.id,
          from: "PENDING",
          to: "CANCELLED",
          actor: "SYSTEM",
          changedById: null,
        });
        return applied.result === "success" ? applied : null;
      });
      // Another path (a payment, a switch, staff) got there first: nothing to do.
      if (!cancelled) continue;
      result.expired += 1;
      if (cancelled.availabilityChanged) result.availabilityChanged = true;
      logPaymentEvent("payment order expired", { orderId: order.id, orderNumber: order.orderNumber });
      const { changedAt } = cancelled;
      after(() => sendOrderStatusEmail({ orderId: order.id, from: "PENDING", to: "CANCELLED", actor: "SYSTEM", changedAt }));
    } catch (error) {
      // Skipped until the next run; one failing order never stops the rest.
      logPaymentEvent("payment sweep failed", { orderId: order.id, reason: describeError(error) });
    }
  }
  return result;
}

/** Expires the caches an expiry touches, as far as the context allows (see `SweepContext`). */
export function revalidateAfterExpiry(result: ExpiryResult, context: SweepContext): void {
  if (result.expired === 0 || context === "render") return;
  if (context === "action") {
    updateTag("popularity");
    if (result.availabilityChanged) updateTag("catalog");
  } else {
    revalidateTag("popularity", { expire: 0 });
    if (result.availabilityChanged) revalidateTag("catalog", { expire: 0 });
  }
  if (result.availabilityChanged) revalidatePath("/[locale]", "layout");
}

/**
 * The opportunistic sweep for pages and actions (research R9): never breaks the caller, whatever
 * goes wrong.
 */
export async function sweepOverduePayments(
  context: SweepContext,
  filter: { orderId?: string; userId?: string } = {},
): Promise<void> {
  try {
    revalidateAfterExpiry(await expireOverduePayments(new Date(), filter), context);
  } catch (error) {
    logPaymentEvent("payment sweep failed", { orderId: filter.orderId, reason: describeError(error) });
  }
}

/** Drops processed-event records older than the retention window (data-model.md "PaymentEvent"). */
export async function purgeOldPaymentEvents(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - PAYMENT_EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const { count } = await prisma.paymentEvent.deleteMany({ where: { receivedAt: { lt: cutoff } } });
  return count;
}
