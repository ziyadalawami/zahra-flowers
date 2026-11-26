import { describe, expect, it } from "vitest";
import {
  type CouponForEvaluation,
  couponDiscountMinor,
  couponStatus,
  countsAsCouponUse,
  decideCouponAttempt,
  evaluateCoupon,
  normalizeCouponCode,
} from "@/lib/coupons/coupon-rules";

// specs/018-discount-coupons FR-002–FR-010, FR-027, research R2, R4, R9, R14.

const PERCENT_15 = { kind: "PERCENTAGE", percent: 15, amountMinor: null, maxDiscountMinor: null } as const;

function coupon(overrides: Partial<CouponForEvaluation> = {}): CouponForEvaluation {
  return {
    ...PERCENT_15,
    enabled: true,
    expiresOn: "2026-12-31",
    usageLimit: 10,
    perCustomerLimit: 1,
    minOrderMinor: null,
    ...overrides,
  };
}

const TODAY = "2026-11-23";

describe("normalizeCouponCode", () => {
  it("trims, upper-cases and keeps a valid code", () => {
    expect(normalizeCouponCode(" spring15 ")).toBe("SPRING15");
    expect(normalizeCouponCode("summer-sale")).toBe("SUMMER-SALE");
  });

  it("reads Arabic-Indic and Eastern Arabic-Indic digits as Western ones", () => {
    expect(normalizeCouponCode("ABC٣")).toBe("ABC3");
    expect(normalizeCouponCode("ab۱۲")).toBe("AB12");
  });

  it("refuses letters outside A–Z, spaces inside, and the wrong length", () => {
    expect(normalizeCouponCode("عيد")).toBeNull();
    expect(normalizeCouponCode("AB CD")).toBeNull();
    expect(normalizeCouponCode("AB")).toBeNull();
    expect(normalizeCouponCode("A".repeat(33))).toBeNull();
    expect(normalizeCouponCode("")).toBeNull();
    expect(normalizeCouponCode(42)).toBeNull();
  });
});

describe("couponDiscountMinor", () => {
  it("takes the percentage of the subtotal", () => {
    expect(couponDiscountMinor({ coupon: PERCENT_15, subtotalMinor: 12000 })).toBe(1800);
  });

  it("rounds a percentage down to the smallest unit", () => {
    expect(couponDiscountMinor({ coupon: PERCENT_15, subtotalMinor: 1005 })).toBe(150);
  });

  it("stops a percentage at the maximum discount", () => {
    const half = { kind: "PERCENTAGE", percent: 50, amountMinor: null, maxDiscountMinor: 10000 } as const;
    expect(couponDiscountMinor({ coupon: half, subtotalMinor: 30000 })).toBe(10000);
    expect(couponDiscountMinor({ coupon: half, subtotalMinor: 10000 })).toBe(5000);
  });

  it("takes the whole subtotal at 100%", () => {
    const all = { kind: "PERCENTAGE", percent: 100, amountMinor: null, maxDiscountMinor: null } as const;
    expect(couponDiscountMinor({ coupon: all, subtotalMinor: 4321 })).toBe(4321);
  });

  it("caps a fixed amount at the subtotal", () => {
    const fixed = { kind: "FIXED_AMOUNT", percent: null, amountMinor: 2000, maxDiscountMinor: null } as const;
    expect(couponDiscountMinor({ coupon: fixed, subtotalMinor: 1500 })).toBe(1500);
    expect(couponDiscountMinor({ coupon: fixed, subtotalMinor: 5000 })).toBe(2000);
  });
});

describe("evaluateCoupon", () => {
  const base = { subtotalMinor: 12000, today: TODAY, totalUses: 0, customerUses: 0 };

  it("applies a valid coupon with its discount", () => {
    expect(evaluateCoupon({ ...base, coupon: coupon() })).toEqual({ ok: true, discountMinor: 1800 });
  });

  it("treats unknown and disabled coupons the same way, before any other reason", () => {
    expect(evaluateCoupon({ ...base, coupon: null })).toEqual({ ok: false, reason: "invalid" });
    expect(evaluateCoupon({ ...base, coupon: coupon({ enabled: false, expiresOn: "2026-01-01" }) })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("is valid on its expiry day and expired the day after", () => {
    expect(evaluateCoupon({ ...base, coupon: coupon({ expiresOn: TODAY }) }).ok).toBe(true);
    expect(evaluateCoupon({ ...base, coupon: coupon({ expiresOn: "2026-11-22" }) })).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("reports used up before already used", () => {
    expect(evaluateCoupon({ ...base, totalUses: 10, customerUses: 1, coupon: coupon() })).toEqual({
      ok: false,
      reason: "usedUp",
    });
    expect(evaluateCoupon({ ...base, totalUses: 3, customerUses: 1, coupon: coupon() })).toEqual({
      ok: false,
      reason: "alreadyUsed",
    });
  });

  it("gives the minimum and the shortfall below the minimum order", () => {
    expect(evaluateCoupon({ ...base, subtotalMinor: 6000, coupon: coupon({ minOrderMinor: 10000 }) })).toEqual({
      ok: false,
      reason: "belowMinimum",
      minimumMinor: 10000,
      shortfallMinor: 4000,
    });
    expect(evaluateCoupon({ ...base, subtotalMinor: 10000, coupon: coupon({ minOrderMinor: 10000 }) }).ok).toBe(true);
  });
});

describe("couponStatus", () => {
  const base = { enabled: true, expiresOn: "2026-12-31", usageLimit: 5, uses: 0, today: TODAY };

  it("derives each status, first match wins", () => {
    expect(couponStatus(base)).toBe("active");
    expect(couponStatus({ ...base, uses: 5 })).toBe("usedUp");
    expect(couponStatus({ ...base, uses: 5, expiresOn: "2026-11-01" })).toBe("expired");
    expect(couponStatus({ ...base, uses: 5, expiresOn: "2026-11-01", enabled: false })).toBe("disabled");
  });
});

describe("countsAsCouponUse", () => {
  const now = new Date("2026-11-23T12:00:00Z");
  const past = new Date("2026-11-23T11:00:00Z");
  const future = new Date("2026-11-23T12:20:00Z");
  const cash = { status: "PENDING", paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "UNPAID", paymentDeadline: null };

  it("counts open and delivered orders", () => {
    expect(countsAsCouponUse(cash, now)).toBe(true);
    expect(countsAsCouponUse({ ...cash, status: "DELIVERED", paymentStatus: "PAID" }, now)).toBe(true);
  });

  it("doesn't count cancelled orders", () => {
    expect(countsAsCouponUse({ ...cash, status: "CANCELLED" }, now)).toBe(false);
  });

  it("doesn't count an unpaid card order past its deadline, even before a sweep", () => {
    expect(countsAsCouponUse({ ...cash, paymentMethod: "CARD", paymentDeadline: past }, now)).toBe(false);
    expect(countsAsCouponUse({ ...cash, paymentMethod: "CARD", paymentStatus: "FAILED", paymentDeadline: past }, now)).toBe(
      false,
    );
  });

  it("counts an unpaid card order within its deadline and a paid one after it", () => {
    expect(countsAsCouponUse({ ...cash, paymentMethod: "CARD", paymentDeadline: future }, now)).toBe(true);
    expect(countsAsCouponUse({ ...cash, paymentMethod: "CARD", paymentStatus: "PAID", paymentDeadline: past }, now)).toBe(
      true,
    );
  });
});

describe("decideCouponAttempt (018 FR-010, 020 FR-018)", () => {
  const NOW = new Date("2026-11-26T12:00:00Z");
  /** `count` failures, the newest `newestSecondsAgo` seconds ago and one second apart, newest first. */
  function failures(count: number, newestSecondsAgo = 10): Date[] {
    return Array.from({ length: count }, (_, index) => new Date(NOW.getTime() - (newestSecondsAgo + index) * 1000));
  }

  it("allows 9 failures for the customer and refuses at 10, with the wait until the oldest leaves the window", () => {
    expect(decideCouponAttempt({ customerFailures: failures(9), deviceFailures: [], now: NOW })).toEqual({ ok: true });
    // The oldest of the 10 is 19 s old, so it leaves the 15-minute window in 900 − 19 s.
    expect(decideCouponAttempt({ customerFailures: failures(10), deviceFailures: [], now: NOW })).toEqual({
      ok: false,
      error: "tooManyAttempts",
      retryAfterSeconds: 900 - 19,
    });
  });

  it("allows 29 failures from one device across accounts and refuses at 30", () => {
    expect(decideCouponAttempt({ customerFailures: [], deviceFailures: failures(29), now: NOW })).toEqual({ ok: true });
    expect(decideCouponAttempt({ customerFailures: [], deviceFailures: failures(30), now: NOW })).toEqual({
      ok: false,
      error: "tooManyAttempts",
      retryAfterSeconds: 900 - 39,
    });
  });

  it("uses the longer wait when both limits refuse", () => {
    const answer = decideCouponAttempt({ customerFailures: failures(10, 600), deviceFailures: failures(30), now: NOW });
    expect(answer).toEqual({ ok: false, error: "tooManyAttempts", retryAfterSeconds: 900 - 39 });
  });

  it("ignores failures older than 15 minutes", () => {
    expect(decideCouponAttempt({ customerFailures: failures(10, 901), deviceFailures: failures(30, 901), now: NOW })).toEqual({
      ok: true,
    });
  });
});
