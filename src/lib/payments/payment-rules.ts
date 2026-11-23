import type { OrderStatusValue } from "@/lib/checkout/order-status";

/**
 * Payment state rules (specs/015-card-payments data-model.md "State rules", research R5, R8,
 * R10, R12). Pure: no Prisma, no environment, so every transition is unit-tested.
 */

/** How long an unpaid card order holds its stock and slot (FR-014, clarification Q1). */
export const PAYMENT_WINDOW_MINUTES = 30;
/** Orders handled per expiry run (research R9). */
export const EXPIRY_BATCH_SIZE = 50;
/** Processed provider event ids are kept this long to recognise repeats (research R7). */
export const PAYMENT_EVENT_RETENTION_DAYS = 90;
/** Stripe Checkout sessions must stay open at least this long from creation (research R10). */
export const MIN_SESSION_MINUTES = 30;

const MINUTE_MS = 60 * 1000;

export type PaymentMethodValue = "CASH_ON_DELIVERY" | "CARD";
export type PaymentStatusValue = "UNPAID" | "PAID" | "FAILED";
export type RefundStateValue = "NONE" | "NEEDED" | "REFUNDED";
export type PaymentAttemptStatusValue = "OPEN" | "SUCCEEDED" | "FAILED" | "CANCELLED" | "EXPIRED";

/** What a verified provider message (or the customer's return through cancel_url) means. */
export type PaymentSignal = "succeeded" | "failed" | "expired" | "cancelled";

export function paymentDeadline(placedAt: Date): Date {
  return new Date(placedAt.getTime() + PAYMENT_WINDOW_MINUTES * MINUTE_MS);
}

/** The Stripe session's end: the order's deadline, but never sooner than Stripe allows. */
export function paymentSessionExpiry(deadline: Date, now: Date): Date {
  const earliest = now.getTime() + MIN_SESSION_MINUTES * MINUTE_MS;
  return new Date(Math.max(deadline.getTime(), earliest));
}

export function isPaymentOverdue(
  order: { paymentStatus: PaymentStatusValue; paymentDeadline: Date | null },
  now: Date,
): boolean {
  return order.paymentStatus !== "PAID" && order.paymentDeadline !== null && now >= order.paymentDeadline;
}

/** The order's payment status after a signal. PAID never moves back (FR-026). */
export function nextPaymentState(current: PaymentStatusValue, signal: PaymentSignal): PaymentStatusValue {
  if (current === "PAID") return "PAID";
  if (signal === "succeeded") return "PAID";
  if (signal === "failed") return "FAILED";
  return current;
}

/** The attempt's status after a signal. SUCCEEDED is final; FAILED may still succeed (another card). */
export function nextAttemptStatus(
  current: PaymentAttemptStatusValue,
  signal: PaymentSignal,
): PaymentAttemptStatusValue {
  if (current === "SUCCEEDED") return "SUCCEEDED";
  switch (signal) {
    case "succeeded":
      return "SUCCEEDED";
    case "failed":
      return current === "OPEN" || current === "FAILED" ? "FAILED" : current;
    case "expired":
      return current === "OPEN" || current === "FAILED" ? "EXPIRED" : current;
    case "cancelled":
      return current === "OPEN" ? "CANCELLED" : current;
  }
}

/**
 * A cash order is paid when the courier collects the money: PAID exactly while DELIVERED
 * (clarification Q2, research R8). Returns null when the payment status doesn't change.
 */
export function cashPaymentStatusAfter(from: OrderStatusValue, to: OrderStatusValue): PaymentStatusValue | null {
  if (to === "DELIVERED" && from !== "DELIVERED") return "PAID";
  if (from === "DELIVERED" && to !== "DELIVERED") return "UNPAID";
  return null;
}

type StatusMove = { from: OrderStatusValue; to: OrderStatusValue };

/**
 * The refund state after a status change of a card order (clarification Q4, research R12).
 * A paid order that is cancelled needs a refund; restoring one that still holds the money clears it.
 */
export function refundStateAfter({
  paymentStatus,
  refundState,
  from,
  to,
}: StatusMove & { paymentStatus: PaymentStatusValue; refundState: RefundStateValue }): RefundStateValue {
  if (to === "CANCELLED" && from !== "CANCELLED") {
    return paymentStatus === "PAID" && refundState === "NONE" ? "NEEDED" : refundState;
  }
  if (from === "CANCELLED" && to !== "CANCELLED" && refundState === "NEEDED") return "NONE";
  return refundState;
}

/** A payment that arrives after the order was cancelled has to go back by hand. */
export function refundStateOnLatePayment(orderStatus: OrderStatusValue, current: RefundStateValue): RefundStateValue {
  return orderStatus === "CANCELLED" && current === "NONE" ? "NEEDED" : current;
}

/**
 * Restoring a cancelled card order that holds no money (it expired, failed, or was refunded by
 * hand) turns it into a cash-on-delivery order, so the expiry can't cancel it again (FR-017a).
 */
export function restoreAsCash({
  paymentMethod,
  paymentStatus,
  refundState,
  from,
  to,
}: StatusMove & {
  paymentMethod: PaymentMethodValue;
  paymentStatus: PaymentStatusValue;
  refundState: RefundStateValue;
}): boolean {
  if (paymentMethod !== "CARD" || from !== "CANCELLED" || to === "CANCELLED") return false;
  return paymentStatus !== "PAID" || refundState === "REFUNDED";
}

type PayableOrder = {
  status: OrderStatusValue;
  paymentMethod: PaymentMethodValue;
  paymentStatus: PaymentStatusValue;
  paymentDeadline: Date | null;
};

/** A Pending card order not yet paid, within its window (FR-012). */
export function canRetryPayment(order: PayableOrder, now: Date): boolean {
  return (
    order.status === "PENDING" &&
    order.paymentMethod === "CARD" &&
    order.paymentStatus !== "PAID" &&
    !isPaymentOverdue(order, now)
  );
}

/** The same orders may switch to cash on delivery (FR-013). */
export function canSwitchToCash(order: PayableOrder, now: Date): boolean {
  return canRetryPayment(order, now);
}

/** Whole minutes left to pay, rounded up, never negative (FR-014 "how long is left"). */
export function minutesLeftToPay(deadline: Date, now: Date): number {
  return Math.max(0, Math.ceil((deadline.getTime() - now.getTime()) / MINUTE_MS));
}

/**
 * The smallest amount the card provider charges, in minor units of each currency
 * (specs/018-discount-coupons FR-017, research R10). From Stripe's "Minimum charge amount by
 * currency" list, https://docs.stripe.com/currencies (checked 2026-11-23). A currency left out
 * here only excludes a total of 0; if the provider still refuses, the existing "payment
 * unavailable" path lets the customer retry or switch to cash.
 */
export const CARD_MINIMUM_MINOR: Readonly<Record<string, number>> = {
  USD: 50,
  AED: 200,
  AUD: 50,
  CAD: 50,
  CHF: 50,
  CZK: 1500,
  DKK: 250,
  EUR: 50,
  GBP: 30,
  HKD: 400,
  INR: 50,
  JPY: 50,
  MXN: 1000,
  MYR: 200,
  NOK: 300,
  NZD: 50,
  PLN: 200,
  SEK: 300,
  SGD: 50,
  ZAR: 50,
};

/** Whether card payment can be offered for this total (FR-017): never at 0 or below the minimum. */
export function cardPaymentAllowed(totalMinor: number, currency: string): boolean {
  if (totalMinor <= 0) return false;
  const minimum = CARD_MINIMUM_MINOR[currency.toUpperCase()];
  return minimum === undefined || totalMinor >= minimum;
}
