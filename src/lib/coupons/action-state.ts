import type { CouponRefusalReason } from "./coupon-rules";

/**
 * Result of `applyCouponAction` (specs/018-discount-coupons contracts/routes.md). Success is a
 * redirect, so only errors come back. Keys are translations under `checkout.coupon.errors`.
 */
export type CouponFieldError = "format" | CouponRefusalReason;
export type CouponFormError = "tooManyAttempts" | "unexpected";

export type CouponActionState =
  | { status: "idle"; nonce?: undefined }
  | {
      status: "error";
      /** Unique per answer, so the form remounts with the typed code. */
      nonce: string;
      /** The code as typed, echoed back so it stays in the field (FR-009). */
      code: string;
      fieldError?: CouponFieldError;
      formError?: CouponFormError;
      /** For `belowMinimum` (FR-009). */
      minimumMinor?: number;
      shortfallMinor?: number;
      /** For `tooManyAttempts`: when the next code may be tried (specs/020 FR-019). */
      retryAfterSeconds?: number;
    };

export const INITIAL_COUPON_STATE: CouponActionState = { status: "idle" };
