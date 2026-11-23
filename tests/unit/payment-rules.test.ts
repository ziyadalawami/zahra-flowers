import { describe, expect, it } from "vitest";
import { ORDER_STATUSES } from "@/lib/checkout/order-status";
import {
  canRetryPayment,
  cardPaymentAllowed,
  canSwitchToCash,
  cashPaymentStatusAfter,
  isPaymentOverdue,
  minutesLeftToPay,
  nextAttemptStatus,
  nextPaymentState,
  paymentDeadline,
  paymentSessionExpiry,
  refundStateAfter,
  refundStateOnLatePayment,
  restoreAsCash,
  type PaymentAttemptStatusValue,
  type PaymentSignal,
  type PaymentStatusValue,
} from "@/lib/payments/payment-rules";

/** specs/015-card-payments data-model.md "State rules". */

const PLACED = new Date("2026-11-22T10:00:00Z");
const DEADLINE = new Date("2026-11-22T10:30:00Z");
const SIGNALS: PaymentSignal[] = ["succeeded", "failed", "expired", "cancelled"];

describe("nextPaymentState", () => {
  it.each([
    ["UNPAID", "succeeded", "PAID"],
    ["UNPAID", "failed", "FAILED"],
    ["UNPAID", "expired", "UNPAID"],
    ["UNPAID", "cancelled", "UNPAID"],
    ["FAILED", "succeeded", "PAID"],
    ["FAILED", "failed", "FAILED"],
    ["FAILED", "expired", "FAILED"],
  ] as const)("%s + %s → %s", (current, signal, expected) => {
    expect(nextPaymentState(current, signal)).toBe(expected);
  });

  it.each(SIGNALS)("PAID never moves back on %s (FR-026)", (signal) => {
    expect(nextPaymentState("PAID", signal)).toBe("PAID");
  });
});

describe("nextAttemptStatus", () => {
  const cases: [PaymentAttemptStatusValue, PaymentSignal, PaymentAttemptStatusValue][] = [
    ["OPEN", "succeeded", "SUCCEEDED"],
    ["OPEN", "failed", "FAILED"],
    ["OPEN", "expired", "EXPIRED"],
    ["OPEN", "cancelled", "CANCELLED"],
    ["FAILED", "succeeded", "SUCCEEDED"],
    ["FAILED", "expired", "EXPIRED"],
    ["FAILED", "cancelled", "FAILED"],
    ["EXPIRED", "failed", "EXPIRED"],
    ["CANCELLED", "expired", "CANCELLED"],
    ["EXPIRED", "succeeded", "SUCCEEDED"],
  ];
  it.each(cases)("%s + %s → %s", (current, signal, expected) => {
    expect(nextAttemptStatus(current, signal)).toBe(expected);
  });

  it.each(SIGNALS)("SUCCEEDED is final on %s", (signal) => {
    expect(nextAttemptStatus("SUCCEEDED", signal)).toBe("SUCCEEDED");
  });
});

describe("cashPaymentStatusAfter (clarification Q2)", () => {
  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES) {
      const expected = to === "DELIVERED" && from !== "DELIVERED" ? "PAID" : from === "DELIVERED" && to !== "DELIVERED" ? "UNPAID" : null;
      it(`${from} → ${to} gives ${expected}`, () => {
        expect(cashPaymentStatusAfter(from, to)).toBe(expected);
      });
    }
  }
});

describe("refund rules (clarification Q4)", () => {
  it("a paid order that is cancelled needs a refund, from any open status", () => {
    for (const from of ["PENDING", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const) {
      expect(refundStateAfter({ paymentStatus: "PAID", refundState: "NONE", from, to: "CANCELLED" })).toBe("NEEDED");
    }
  });

  it("an unpaid order that is cancelled needs none", () => {
    expect(refundStateAfter({ paymentStatus: "UNPAID", refundState: "NONE", from: "PENDING", to: "CANCELLED" })).toBe("NONE");
    expect(refundStateAfter({ paymentStatus: "FAILED", refundState: "NONE", from: "PENDING", to: "CANCELLED" })).toBe("NONE");
  });

  it("restoring a paid order clears a pending refund", () => {
    expect(refundStateAfter({ paymentStatus: "PAID", refundState: "NEEDED", from: "CANCELLED", to: "PENDING" })).toBe("NONE");
  });

  it("other moves keep the state", () => {
    expect(refundStateAfter({ paymentStatus: "PAID", refundState: "NONE", from: "PENDING", to: "PREPARING" })).toBe("NONE");
    expect(refundStateAfter({ paymentStatus: "PAID", refundState: "REFUNDED", from: "CANCELLED", to: "PENDING" })).toBe("REFUNDED");
  });

  it("a payment confirmed after cancellation needs a refund", () => {
    expect(refundStateOnLatePayment("CANCELLED", "NONE")).toBe("NEEDED");
    expect(refundStateOnLatePayment("PENDING", "NONE")).toBe("NONE");
    expect(refundStateOnLatePayment("CANCELLED", "REFUNDED")).toBe("REFUNDED");
  });
});

describe("restoreAsCash (FR-017a)", () => {
  const base = { paymentMethod: "CARD", from: "CANCELLED", to: "PENDING" } as const;
  it.each([
    ["UNPAID", "NONE", true],
    ["FAILED", "NONE", true],
    ["PAID", "REFUNDED", true],
    ["PAID", "NEEDED", false],
    ["PAID", "NONE", false],
  ] as const)("a cancelled card order %s / %s → %s", (paymentStatus, refundState, expected) => {
    expect(restoreAsCash({ ...base, paymentStatus, refundState })).toBe(expected);
  });

  it("only applies to card orders leaving Cancelled", () => {
    expect(restoreAsCash({ ...base, paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "UNPAID", refundState: "NONE" })).toBe(false);
    expect(restoreAsCash({ ...base, from: "PENDING", to: "PREPARING", paymentStatus: "UNPAID", refundState: "NONE" })).toBe(false);
    expect(restoreAsCash({ ...base, to: "CANCELLED", paymentStatus: "UNPAID", refundState: "NONE" })).toBe(false);
  });
});

describe("deadline and windows", () => {
  it("gives 30 minutes from placement", () => {
    expect(paymentDeadline(PLACED)).toEqual(DEADLINE);
  });

  it("is overdue from the exact deadline, never when paid or without a deadline", () => {
    expect(isPaymentOverdue({ paymentStatus: "UNPAID", paymentDeadline: DEADLINE }, new Date(DEADLINE.getTime() - 1))).toBe(false);
    expect(isPaymentOverdue({ paymentStatus: "UNPAID", paymentDeadline: DEADLINE }, DEADLINE)).toBe(true);
    expect(isPaymentOverdue({ paymentStatus: "PAID", paymentDeadline: DEADLINE }, DEADLINE)).toBe(false);
    expect(isPaymentOverdue({ paymentStatus: "UNPAID", paymentDeadline: null }, DEADLINE)).toBe(false);
  });

  it("keeps a session open at least 30 minutes, and until the deadline", () => {
    expect(paymentSessionExpiry(DEADLINE, PLACED)).toEqual(DEADLINE);
    const late = new Date("2026-11-22T10:20:00Z");
    expect(paymentSessionExpiry(DEADLINE, late)).toEqual(new Date("2026-11-22T10:50:00Z"));
  });

  it("counts minutes left, rounded up and never negative", () => {
    expect(minutesLeftToPay(DEADLINE, new Date("2026-11-22T10:10:30Z"))).toBe(20);
    expect(minutesLeftToPay(DEADLINE, new Date("2026-11-22T10:31:00Z"))).toBe(0);
  });
});

describe("retry and switch eligibility (FR-012, FR-013)", () => {
  const before = new Date("2026-11-22T10:10:00Z");
  const order = { status: "PENDING", paymentMethod: "CARD", paymentStatus: "UNPAID", paymentDeadline: DEADLINE } as const;

  it.each(["UNPAID", "FAILED"] as const)("allows a Pending %s card order within its window", (paymentStatus) => {
    expect(canRetryPayment({ ...order, paymentStatus }, before)).toBe(true);
    expect(canSwitchToCash({ ...order, paymentStatus }, before)).toBe(true);
  });

  it.each([
    ["paid", { paymentStatus: "PAID" as PaymentStatusValue }],
    ["cash", { paymentMethod: "CASH_ON_DELIVERY" as const }],
    ["not pending", { status: "PREPARING" as const }],
    ["cancelled", { status: "CANCELLED" as const }],
  ])("refuses a %s order", (_label, change) => {
    expect(canRetryPayment({ ...order, ...change }, before)).toBe(false);
  });

  it("refuses once the window has ended", () => {
    expect(canRetryPayment(order, DEADLINE)).toBe(false);
    expect(canSwitchToCash(order, DEADLINE)).toBe(false);
  });
});

// specs/018-discount-coupons FR-017, research R10.
describe("cardPaymentAllowed", () => {
  it("never allows a total of 0", () => {
    expect(cardPaymentAllowed(0, "USD")).toBe(false);
    expect(cardPaymentAllowed(0, "XYZ")).toBe(false);
  });

  it("follows the provider minimum for a listed currency", () => {
    expect(cardPaymentAllowed(49, "USD")).toBe(false);
    expect(cardPaymentAllowed(50, "USD")).toBe(true);
    expect(cardPaymentAllowed(199, "aed")).toBe(false);
  });

  it("allows any positive total in an unlisted currency", () => {
    expect(cardPaymentAllowed(1, "XYZ")).toBe(true);
  });
});
