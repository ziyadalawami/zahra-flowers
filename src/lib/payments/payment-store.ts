import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { formatOrderNumber } from "@/lib/checkout/order-rules";
import { prisma } from "@/lib/db";
import { getSiteTranslator } from "@/lib/email/render";
import { env } from "@/lib/env";
import { getGateway, type PaymentGateway, type SessionState } from "./gateway";
import { describeError, logPaymentEvent } from "./log";
import {
  canRetryPayment,
  canSwitchToCash,
  isPaymentOverdue,
  nextAttemptStatus,
  nextPaymentState,
  paymentSessionExpiry,
  refundStateOnLatePayment,
  type PaymentSignal,
} from "./payment-rules";
import { amountMatches, PROVIDER_EVENT_TYPES, toPaymentSignal, type ProviderEvent } from "./payment-signal";

/**
 * Payment writes (specs/015-card-payments research R5–R11). Provider calls happen outside
 * database transactions; every state change happens inside one that locks the order row, the same
 * row staff status changes, customer cancels, the expiry and the switch to cash update, so they
 * never interleave. Server-only.
 */

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function lockOrder(tx: Tx, orderId: string): Promise<void> {
  // Parameterized raw SQL (constitution VI): Prisma has no SELECT … FOR UPDATE.
  await tx.$queryRaw`SELECT "id" FROM "orders" WHERE "id" = ${orderId} FOR UPDATE`;
}

export type ApplyEventResult =
  | { outcome: "duplicate" | "ignored" }
  /** `becamePaid`: the order just became paid and is still live, so its confirmation email is due.
   *  A late payment on a cancelled order is recorded (refund needed) but emails nothing. */
  | { outcome: "applied"; orderId: string; signal: PaymentSignal; becamePaid: boolean };

/**
 * Applies one verified provider event (research R7): recorded once by id, mapped to a signal, then
 * the attempt and the order move by the pure rules. A repeat, an older event or one for an unknown
 * attempt changes nothing (FR-026).
 */
export async function applyProviderEvent(event: ProviderEvent, provider: "STRIPE" | "FAKE"): Promise<ApplyEventResult> {
  const result = await prisma.$transaction(async (tx): Promise<ApplyEventResult> => {
    const { count } = await tx.paymentEvent.createMany({
      data: [{ id: event.id, provider, type: event.type, orderId: event.orderId }],
      skipDuplicates: true,
    });
    if (count === 0) return { outcome: "duplicate" };

    const mapped = toPaymentSignal(event);
    if (mapped.signal === "ignored") return { outcome: "ignored" };

    const attempt = await tx.paymentAttempt.findFirst({
      where: event.attemptId ? { id: event.attemptId } : { sessionId: event.sessionId },
      select: { id: true, orderId: true, status: true },
    });
    if (!attempt) return { outcome: "ignored" };

    await lockOrder(tx, attempt.orderId);
    const order = await tx.order.findUniqueOrThrow({
      where: { id: attempt.orderId },
      select: { status: true, paymentStatus: true, refundState: true, totalMinor: true, currency: true, orderNumber: true },
    });
    const details = { orderId: attempt.orderId, orderNumber: order.orderNumber, attemptId: attempt.id, eventId: event.id };

    if (mapped.signal === "succeeded") {
      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: nextAttemptStatus(attempt.status, "succeeded"), paymentIntentId: mapped.paymentIntentId },
      });
      if (!amountMatches(mapped, order)) {
        // Paid, but not the stored total: staff see it on the order page (contracts/payments.md).
        logPaymentEvent("payment amount mismatch", details);
        return { outcome: "applied", orderId: attempt.orderId, signal: "succeeded", becamePaid: false };
      }
      const becamePaid = order.paymentStatus !== "PAID";
      if (becamePaid) {
        await tx.order.update({
          where: { id: attempt.orderId },
          data: {
            paymentMethod: "CARD",
            paymentStatus: nextPaymentState(order.paymentStatus, "succeeded"),
            paidAt: new Date(),
            paymentReference: mapped.paymentIntentId,
            paymentDeadline: null,
            refundState: refundStateOnLatePayment(order.status, order.refundState),
          },
        });
      }
      logPaymentEvent("payment succeeded", { ...details, paymentIntentId: mapped.paymentIntentId ?? undefined, status: order.status });
      return { outcome: "applied", orderId: attempt.orderId, signal: "succeeded", becamePaid: becamePaid && order.status !== "CANCELLED" };
    }

    if (mapped.signal === "failed") {
      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: nextAttemptStatus(attempt.status, "failed"), failureCode: mapped.failureCode },
      });
      const next = nextPaymentState(order.paymentStatus, "failed");
      if (next !== order.paymentStatus) {
        await tx.order.update({ where: { id: attempt.orderId }, data: { paymentStatus: next } });
      }
      logPaymentEvent("payment failed", { ...details, reason: mapped.failureCode });
      return { outcome: "applied", orderId: attempt.orderId, signal: "failed", becamePaid: false };
    }

    await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { status: nextAttemptStatus(attempt.status, "expired") } });
    logPaymentEvent("payment attempt expired", details);
    return { outcome: "applied", orderId: attempt.orderId, signal: "expired", becamePaid: false };
  });
  if (result.outcome !== "applied") {
    logPaymentEvent(result.outcome === "duplicate" ? "payment event duplicate" : "payment event ignored", {
      eventId: event.id,
      eventType: event.type,
      orderId: event.orderId ?? undefined,
    });
  }
  return result;
}

/** A provider session's state as an event, so a server-side lookup takes the webhook's path. */
function stateAsEvent(
  attempt: { id: string; orderId: string; sessionId: string },
  state: SessionState,
  reason: string,
): ProviderEvent | null {
  if (state.status === "open") return null;
  const paid = state.status === "complete" && state.paid;
  return {
    id: `${reason}:${paid ? "paid" : "expired"}:${attempt.sessionId}`,
    type: paid ? PROVIDER_EVENT_TYPES.sessionCompleted : PROVIDER_EVENT_TYPES.sessionExpired,
    attemptId: attempt.id,
    orderId: attempt.orderId,
    sessionId: attempt.sessionId,
    paymentIntentId: state.paymentIntentId,
    amountMinor: state.amountMinor,
    currency: state.currency,
    failureCode: null,
    paid,
  };
}

/** Attempts whose provider session may still take money: open ones and declined ones (Stripe lets
 *  the customer try another card on the same page). */
async function liveAttempts(orderId: string) {
  return prisma.paymentAttempt.findMany({
    where: { orderId, status: { in: ["OPEN", "FAILED"] }, sessionId: { not: null } },
    select: { id: true, orderId: true, sessionId: true, status: true },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Ends every session that could still take money (research R10). A session that turns out to be
 * paid is applied as a success instead, so the caller stops: `{ paid: true }`.
 */
export async function closeLiveSessions(
  orderId: string,
  gateway: PaymentGateway,
): Promise<{ paid: boolean; becamePaid: boolean }> {
  for (const attempt of await liveAttempts(orderId)) {
    const sessionId = attempt.sessionId as string;
    const state = await gateway.expireSession(sessionId);
    if (state.status === "complete" && state.paid) {
      const event = stateAsEvent({ ...attempt, sessionId }, state, "close");
      const applied = event ? await applyProviderEvent(event, gateway.provider) : null;
      return { paid: true, becamePaid: applied?.outcome === "applied" && applied.becamePaid };
    }
    await prisma.paymentAttempt.updateMany({
      where: { id: attempt.id, status: { in: ["OPEN", "FAILED"] } },
      data: { status: "EXPIRED" },
    });
  }
  return { paid: false, becamePaid: false };
}

/**
 * After an unpaid card order is cancelled (by the customer or staff), ends its sessions so it can't
 * be paid later. Best effort, run after the response: a payment that still slips through is
 * recorded with "refund needed" (research R12).
 */
export async function closeSessionsAfterCancel(orderId: string): Promise<void> {
  try {
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { paymentMethod: true, paymentStatus: true } });
    if (order?.paymentMethod !== "CARD" || order.paymentStatus === "PAID") return;
    await closeLiveSessions(orderId, await getGateway());
  } catch (error) {
    logPaymentEvent("payment provider unavailable", { orderId, reason: `closeAfterCancel:${describeError(error)}` });
  }
}

/**
 * The customer is back from the provider (research R6): asks the provider about the latest live
 * session and applies the answer like a webhook. Never trusts the return URL itself (FR-006).
 */
export async function reconcileOpenAttempt(orderId: string): Promise<{ becamePaid: boolean }> {
  const attempt = await prisma.paymentAttempt.findFirst({
    where: { orderId, status: { in: ["OPEN", "FAILED"] }, sessionId: { not: null } },
    select: { id: true, orderId: true, sessionId: true },
    orderBy: { createdAt: "desc" },
  });
  if (!attempt?.sessionId) return { becamePaid: false };
  const gateway = await getGateway();
  const state = await gateway.retrieveSession(attempt.sessionId);
  const event = stateAsEvent({ ...attempt, sessionId: attempt.sessionId }, state, "reconcile");
  if (!event) return { becamePaid: false };
  const applied = await applyProviderEvent(event, gateway.provider);
  return { becamePaid: applied.outcome === "applied" && applied.becamePaid };
}

/**
 * The customer came back through the provider's cancel link (research R6): the session is ended so
 * it can't be paid later, and the attempt is marked cancelled. A session that was paid after all is
 * applied as a success.
 */
export async function cancelOpenAttempt(orderId: string): Promise<{ becamePaid: boolean }> {
  const attempt = await prisma.paymentAttempt.findFirst({
    where: { orderId, status: "OPEN", sessionId: { not: null } },
    select: { id: true, orderId: true, sessionId: true },
    orderBy: { createdAt: "desc" },
  });
  if (!attempt?.sessionId) return { becamePaid: false };
  const gateway = await getGateway();
  const state = await gateway.expireSession(attempt.sessionId);
  if (state.status === "complete" && state.paid) {
    const event = stateAsEvent({ ...attempt, sessionId: attempt.sessionId }, state, "cancel");
    const applied = event ? await applyProviderEvent(event, gateway.provider) : null;
    return { becamePaid: applied?.outcome === "applied" && applied.becamePaid };
  }
  await prisma.paymentAttempt.updateMany({
    where: { id: attempt.id, status: "OPEN" },
    data: { status: nextAttemptStatus("OPEN", "cancelled") },
  });
  logPaymentEvent("payment attempt cancelled", { orderId, attemptId: attempt.id });
  return { becamePaid: false };
}

export type StartAttemptResult =
  | { result: "redirect"; url: string }
  | { result: "alreadyPaid"; orderId: string; becamePaid: boolean }
  | { result: "expired" | "notPayable" | "unavailable" | "notFound" };

const REUSE_MARGIN_MS = 60 * 1000;

/**
 * Starts (or reuses) a payment session for a Pending card order and returns the provider URL
 * (research R10). At most one session can take money at a time, so an order can't be paid twice.
 */
export async function startPaymentAttempt({
  orderId,
  userId,
  locale,
  now = new Date(),
}: {
  orderId: string;
  userId: string;
  locale: AppLocale;
  now?: Date;
}): Promise<StartAttemptResult> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentMethod: true,
      paymentStatus: true,
      paymentDeadline: true,
      totalMinor: true,
      currency: true,
      user: { select: { email: true } },
    },
  });
  if (!order) return { result: "notFound" };
  if (order.paymentStatus === "PAID") return { result: "alreadyPaid", orderId, becamePaid: false };
  if (!canRetryPayment(order, now)) {
    return { result: isPaymentOverdue(order, now) ? "expired" : "notPayable" };
  }

  // A repeated "Place order" or a double click: the open session is still good.
  const open = await prisma.paymentAttempt.findFirst({
    where: { orderId, status: "OPEN", sessionUrl: { not: null }, expiresAt: { gt: new Date(now.getTime() + REUSE_MARGIN_MS) } },
    select: { sessionUrl: true },
  });
  if (open?.sessionUrl) return { result: "redirect", url: open.sessionUrl };

  const gateway = await getGateway();
  try {
    const closed = await closeLiveSessions(orderId, gateway);
    if (closed.paid) return { result: "alreadyPaid", orderId, becamePaid: closed.becamePaid };
  } catch (error) {
    logPaymentEvent("payment provider unavailable", { orderId, reason: describeError(error) });
    return { result: "unavailable" };
  }

  let attemptId: string;
  try {
    const attempt = await prisma.paymentAttempt.create({
      data: {
        orderId,
        provider: gateway.provider,
        amountMinor: order.totalMinor,
        currency: order.currency,
        expiresAt: paymentSessionExpiry(order.paymentDeadline ?? now, now),
      },
      select: { id: true },
    });
    attemptId = attempt.id;
  } catch {
    // payment_attempts_one_open: another request opened a session a moment ago.
    const other = await prisma.paymentAttempt.findFirst({ where: { orderId, status: "OPEN" }, select: { sessionUrl: true } });
    return other?.sessionUrl ? { result: "redirect", url: other.sessionUrl } : { result: "unavailable" };
  }

  const base = `${env.BETTER_AUTH_URL}/${locale}/orders/${order.orderNumber}`;
  try {
    const session = await gateway.createSession({
      attemptId,
      orderId,
      orderNumber: order.orderNumber,
      amountMinor: order.totalMinor,
      currency: order.currency,
      locale,
      successUrl: `${base}?payment=returned`,
      cancelUrl: `${base}?payment=cancelled`,
      expiresAt: paymentSessionExpiry(order.paymentDeadline ?? now, now),
      customerEmail: order.user.email,
      productName: getSiteTranslator(locale)("payments.productName", { orderNumber: formatOrderNumber(order.orderNumber) }),
    });
    await prisma.paymentAttempt.update({
      where: { id: attemptId },
      data: { sessionId: session.sessionId, sessionUrl: session.url },
    });
    logPaymentEvent("payment attempt started", { orderId, orderNumber: order.orderNumber, attemptId, sessionId: session.sessionId });
    return { result: "redirect", url: session.url };
  } catch (error) {
    // The order stays Unpaid within its window; the customer can retry or switch (spec Edge Cases).
    await prisma.paymentAttempt.update({ where: { id: attemptId }, data: { status: "FAILED", failureCode: "provider_unavailable" } });
    logPaymentEvent("payment provider unavailable", { orderId, attemptId, reason: describeError(error) });
    return { result: "unavailable" };
  }
}

export type SwitchToCashResult =
  | { result: "switched"; orderId: string }
  | { result: "alreadyPaid"; orderId: string; becamePaid: boolean }
  | { result: "expired" | "notPayable" | "notFound" | "unavailable" };

/**
 * The customer pays cash on delivery instead (FR-013, research R11). Every session that could take
 * money is ended first; one that was paid after all wins, and the switch is refused.
 */
export async function switchToCash({
  orderNumber,
  userId,
  now = new Date(),
}: {
  orderNumber: string;
  userId: string;
  now?: Date;
}): Promise<SwitchToCashResult> {
  const order = await prisma.order.findFirst({
    where: { orderNumber, userId },
    select: { id: true, status: true, paymentMethod: true, paymentStatus: true, paymentDeadline: true },
  });
  if (!order) return { result: "notFound" };
  if (order.paymentStatus === "PAID") return { result: "alreadyPaid", orderId: order.id, becamePaid: false };
  if (!canSwitchToCash(order, now)) return { result: isPaymentOverdue(order, now) ? "expired" : "notPayable" };

  try {
    const closed = await closeLiveSessions(order.id, await getGateway());
    if (closed.paid) return { result: "alreadyPaid", orderId: order.id, becamePaid: closed.becamePaid };
  } catch (error) {
    logPaymentEvent("payment provider unavailable", { orderId: order.id, reason: describeError(error) });
    return { result: "unavailable" };
  }

  const switched = await prisma.$transaction(async (tx) => {
    await lockOrder(tx, order.id);
    const { count } = await tx.order.updateMany({
      where: {
        id: order.id,
        status: "PENDING",
        paymentMethod: "CARD",
        paymentStatus: { in: ["UNPAID", "FAILED"] },
        paymentDeadline: { gt: now },
      },
      data: { paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "UNPAID", paymentDeadline: null },
    });
    return count === 1;
  });
  if (!switched) {
    const current = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true, paymentMethod: true, paymentStatus: true, paymentDeadline: true },
    });
    if (current.paymentStatus === "PAID") return { result: "alreadyPaid", orderId: order.id, becamePaid: false };
    return { result: isPaymentOverdue(current, now) || current.status === "CANCELLED" ? "expired" : "notPayable" };
  }
  logPaymentEvent("payment switched to cash", { orderId: order.id, orderNumber });
  return { result: "switched", orderId: order.id };
}
