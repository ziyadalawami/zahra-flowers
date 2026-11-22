/**
 * Provider messages turned into payment signals (specs/015-card-payments research R5,
 * contracts/payments.md "Gateway interface"). Pure: the gateways normalise their own event shapes
 * into `ProviderEvent`, and this file decides what each one means.
 */

export type ProviderEvent = {
  /** The provider event id (evt_…, fake_evt_…), or `reconcile:<sessionId>` for a server-side lookup. */
  id: string;
  type: string;
  attemptId: string | null;
  orderId: string | null;
  sessionId: string | null;
  paymentIntentId: string | null;
  amountMinor: number | null;
  /** Upper case, like `orders.currency`. */
  currency: string | null;
  failureCode: string | null;
  /** For a completed session: whether the money was taken. */
  paid: boolean;
};

export const PROVIDER_EVENT_TYPES = {
  sessionCompleted: "checkout.session.completed",
  sessionExpired: "checkout.session.expired",
  paymentFailed: "payment_intent.payment_failed",
} as const;

export type SignalResult =
  | { signal: "succeeded"; paymentIntentId: string | null; amountMinor: number | null; currency: string | null }
  | { signal: "failed"; failureCode: string }
  | { signal: "expired" }
  | { signal: "ignored" };

export function toPaymentSignal(event: ProviderEvent): SignalResult {
  if (!event.attemptId && !event.sessionId) return { signal: "ignored" };
  switch (event.type) {
    case PROVIDER_EVENT_TYPES.sessionCompleted:
      return event.paid
        ? {
            signal: "succeeded",
            paymentIntentId: event.paymentIntentId,
            amountMinor: event.amountMinor,
            currency: event.currency,
          }
        : { signal: "ignored" };
    case PROVIDER_EVENT_TYPES.paymentFailed:
      return { signal: "failed", failureCode: event.failureCode ?? "generic" };
    case PROVIDER_EVENT_TYPES.sessionExpired:
      return { signal: "expired" };
    default:
      return { signal: "ignored" };
  }
}

/** A success is applied only when it paid exactly the order's stored total (constitution VIII). */
export function amountMatches(
  signal: { amountMinor: number | null; currency: string | null },
  order: { totalMinor: number; currency: string },
): boolean {
  return signal.amountMinor === order.totalMinor && signal.currency?.toUpperCase() === order.currency.toUpperCase();
}

/** Decline codes the order page explains in plain words; everything else reads as `generic`. */
export const DECLINE_REASON_KEYS = {
  card_declined: "cardDeclined",
  insufficient_funds: "insufficientFunds",
  expired_card: "expiredCard",
  incorrect_cvc: "incorrectCvc",
  processing_error: "processingError",
} as const;

export type DeclineReasonKey = (typeof DECLINE_REASON_KEYS)[keyof typeof DECLINE_REASON_KEYS] | "generic";

export function declineReasonKey(code: string | null): DeclineReasonKey {
  if (code && Object.hasOwn(DECLINE_REASON_KEYS, code)) {
    return DECLINE_REASON_KEYS[code as keyof typeof DECLINE_REASON_KEYS];
  }
  return "generic";
}
