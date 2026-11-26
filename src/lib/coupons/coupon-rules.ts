import { decideWindowLimit, longestWait } from "@/lib/auth/throttle";
import { toLatinDigits } from "@/lib/catalog/price-input";
import type { IsoDate } from "@/lib/checkout/delivery-date";

/**
 * Coupon rules as plain functions (specs/018-discount-coupons research R1, R2, R4, R9, R14;
 * data-model.md "Pure rules"). No Next or Prisma imports, so they are unit-tested directly.
 */

/** Kept in step with the `coupons_code_format` CHECK in the migration (FR-002). */
export const COUPON_CODE_PATTERN = /^[A-Z0-9-]{3,32}$/;
/** Longest input accepted before normalization. */
export const COUPON_CODE_INPUT_MAX = 64;

/** At most this many unsuccessful attempts per customer in the window (FR-010, research R9). */
export const MAX_COUPON_FAILURES = 10;
/** And per device across all accounts (specs/020-roles-security-hardening FR-018, research R3). */
export const MAX_COUPON_DEVICE_FAILURES = 30;
export const COUPON_FAILURE_WINDOW_MINUTES = 15;
/** Failure rows older than this are deleted when a new one is recorded. */
export const COUPON_FAILURE_RETENTION_HOURS = 24;

/**
 * A code as typed (checkout, admin form, order filter) → the stored form, or null when it can't
 * be a code. Spaces around it are ignored, Arabic-Indic digits read as Western ones, and letter
 * case doesn't matter (FR-002, research R14).
 */
export function normalizeCouponCode(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > COUPON_CODE_INPUT_MAX) return null;
  const code = toLatinDigits(raw.trim()).toUpperCase();
  return COUPON_CODE_PATTERN.test(code) ? code : null;
}

export type CouponKindValue = "PERCENTAGE" | "FIXED_AMOUNT";

export type CouponTerms = {
  kind: CouponKindValue;
  percent: number | null;
  amountMinor: number | null;
  maxDiscountMinor: number | null;
};

/**
 * The discount on a products subtotal (FR-003, research R4). Percentages round down to the
 * smallest unit and stop at the maximum discount when one is set; a fixed amount stops at the
 * subtotal. The delivery fee is never part of it.
 */
export function couponDiscountMinor({ coupon, subtotalMinor }: { coupon: CouponTerms; subtotalMinor: number }): number {
  if (!Number.isSafeInteger(subtotalMinor) || subtotalMinor < 0) {
    throw new RangeError("The subtotal must be a non-negative whole number of minor units");
  }
  let discount: number;
  if (coupon.kind === "PERCENTAGE") {
    const percent = coupon.percent ?? 0;
    // Integer arithmetic only (constitution VIII): floor(subtotal × percent / 100).
    discount = Math.floor((subtotalMinor * percent) / 100);
    if (coupon.maxDiscountMinor !== null) discount = Math.min(discount, coupon.maxDiscountMinor);
  } else {
    discount = coupon.amountMinor ?? 0;
  }
  return Math.max(0, Math.min(discount, subtotalMinor));
}

export type CouponForEvaluation = CouponTerms & {
  enabled: boolean;
  expiresOn: IsoDate;
  usageLimit: number;
  perCustomerLimit: number;
  minOrderMinor: number | null;
};

export type CouponRefusalReason = "invalid" | "expired" | "usedUp" | "alreadyUsed" | "belowMinimum";

export type CouponEvaluation =
  | { ok: true; discountMinor: number }
  | { ok: false; reason: CouponRefusalReason; minimumMinor?: number; shortfallMinor?: number };

/**
 * Whether a coupon applies, and its discount (FR-004–FR-006, FR-009). Reasons are checked in
 * this order: invalid (unknown or disabled, shown the same way), expired, used up, already used
 * by this customer, below the minimum. `today` is the store's calendar date.
 */
export function evaluateCoupon({
  coupon,
  subtotalMinor,
  today,
  totalUses,
  customerUses,
}: {
  coupon: CouponForEvaluation | null;
  subtotalMinor: number;
  today: IsoDate;
  totalUses: number;
  customerUses: number;
}): CouponEvaluation {
  if (!coupon || !coupon.enabled) return { ok: false, reason: "invalid" };
  // ISO dates compare correctly as strings; the expiry day itself is still valid (FR-005).
  if (coupon.expiresOn < today) return { ok: false, reason: "expired" };
  if (totalUses >= coupon.usageLimit) return { ok: false, reason: "usedUp" };
  if (customerUses >= coupon.perCustomerLimit) return { ok: false, reason: "alreadyUsed" };
  if (coupon.minOrderMinor !== null && subtotalMinor < coupon.minOrderMinor) {
    return {
      ok: false,
      reason: "belowMinimum",
      minimumMinor: coupon.minOrderMinor,
      shortfallMinor: coupon.minOrderMinor - subtotalMinor,
    };
  }
  return { ok: true, discountMinor: couponDiscountMinor({ coupon, subtotalMinor }) };
}

export type CouponStatus = "disabled" | "expired" | "usedUp" | "active";

/** The admin status, derived and never stored (research R1); the first match wins. */
export function couponStatus({
  enabled,
  expiresOn,
  usageLimit,
  uses,
  today,
}: {
  enabled: boolean;
  expiresOn: IsoDate;
  usageLimit: number;
  uses: number;
  today: IsoDate;
}): CouponStatus {
  if (!enabled) return "disabled";
  if (expiresOn < today) return "expired";
  if (uses >= usageLimit) return "usedUp";
  return "active";
}

export const COUPON_STATUSES = ["active", "disabled", "expired", "usedUp"] as const satisfies readonly CouponStatus[];

/**
 * Whether an order counts toward its coupon's limits (FR-006, FR-018, research R2): not
 * cancelled, and not an unpaid card order whose payment time has run out, even before a sweep
 * has cancelled it. `countCouponUses` turns the same rule into a database query.
 */
export function countsAsCouponUse(
  order: {
    status: string;
    paymentMethod: string;
    paymentStatus: string;
    paymentDeadline: Date | null;
  },
  now: Date,
): boolean {
  if (order.status === "CANCELLED") return false;
  const overdueCard =
    order.paymentMethod === "CARD" &&
    order.paymentStatus !== "PAID" &&
    order.paymentDeadline !== null &&
    order.paymentDeadline.getTime() < now.getTime();
  return !overdueCard;
}

export type CouponAttemptDecision = { ok: true } | { ok: false; error: "tooManyAttempts"; retryAfterSeconds: number };

/**
 * The attempt limits: refused while the customer has 10 unsuccessful codes in the last 15 minutes
 * (018 FR-010) or the device has 30 across all accounts (020 FR-018), until the oldest counted
 * failure leaves the window; the longer wait wins. Failure times are newest first.
 */
export function decideCouponAttempt({
  customerFailures,
  deviceFailures,
  now,
}: {
  customerFailures: readonly Date[];
  deviceFailures: readonly Date[];
  now: Date;
}): CouponAttemptDecision {
  const windowMs = COUPON_FAILURE_WINDOW_MINUTES * 60_000;
  const decision = longestWait(
    decideWindowLimit({ recent: customerFailures, limit: MAX_COUPON_FAILURES, windowMs, now }),
    decideWindowLimit({ recent: deviceFailures, limit: MAX_COUPON_DEVICE_FAILURES, windowMs, now }),
  );
  return decision.allowed
    ? { ok: true }
    : { ok: false, error: "tooManyAttempts", retryAfterSeconds: decision.retryAfterSeconds };
}
