import { describe, expect, it } from "vitest";
import { amountMatches, declineReasonKey, toPaymentSignal, type ProviderEvent } from "@/lib/payments/payment-signal";

/** specs/015-card-payments research R5. */

const EVENT: ProviderEvent = {
  id: "evt_1",
  type: "checkout.session.completed",
  attemptId: "att_1",
  orderId: "ord_1",
  sessionId: "cs_test_1",
  paymentIntentId: "pi_1",
  amountMinor: 9000,
  currency: "USD",
  failureCode: null,
  paid: true,
};

describe("toPaymentSignal", () => {
  it("turns a paid completed session into success", () => {
    expect(toPaymentSignal(EVENT)).toEqual({ signal: "succeeded", paymentIntentId: "pi_1", amountMinor: 9000, currency: "USD" });
  });

  it("ignores a completed session that wasn't paid", () => {
    expect(toPaymentSignal({ ...EVENT, paid: false })).toEqual({ signal: "ignored" });
  });

  it("turns a failed PaymentIntent into failure with its decline code", () => {
    expect(toPaymentSignal({ ...EVENT, type: "payment_intent.payment_failed", failureCode: "card_declined" })).toEqual({
      signal: "failed",
      failureCode: "card_declined",
    });
    expect(toPaymentSignal({ ...EVENT, type: "payment_intent.payment_failed" })).toEqual({ signal: "failed", failureCode: "generic" });
  });

  it("turns an expired session into expiry", () => {
    expect(toPaymentSignal({ ...EVENT, type: "checkout.session.expired" })).toEqual({ signal: "expired" });
  });

  it("ignores unknown types and events without our metadata", () => {
    expect(toPaymentSignal({ ...EVENT, type: "charge.refunded" })).toEqual({ signal: "ignored" });
    expect(toPaymentSignal({ ...EVENT, attemptId: null, sessionId: null })).toEqual({ signal: "ignored" });
  });
});

describe("amountMatches", () => {
  const order = { totalMinor: 9000, currency: "USD" };
  it("needs the exact amount and currency, in any case", () => {
    expect(amountMatches({ amountMinor: 9000, currency: "usd" }, order)).toBe(true);
    expect(amountMatches({ amountMinor: 8999, currency: "USD" }, order)).toBe(false);
    expect(amountMatches({ amountMinor: 9000, currency: "EUR" }, order)).toBe(false);
    expect(amountMatches({ amountMinor: null, currency: null }, order)).toBe(false);
  });
});

describe("declineReasonKey", () => {
  it.each([
    ["card_declined", "cardDeclined"],
    ["insufficient_funds", "insufficientFunds"],
    ["expired_card", "expiredCard"],
    ["incorrect_cvc", "incorrectCvc"],
    ["processing_error", "processingError"],
    ["do_not_honor", "generic"],
    ["toString", "generic"],
    [null, "generic"],
  ] as const)("%s → %s", (code, key) => {
    expect(declineReasonKey(code)).toBe(key);
  });
});
