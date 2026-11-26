/**
 * Pure throttle decisions (research R6, data-model.md "Throttle rules"). The database reads and
 * writes live in `throttle-store.ts`; everything here is plain data in, decision out.
 */

const MINUTE_MS = 60_000;

export const LOGIN_DEVICE_LIMIT = 5;
export const LOGIN_DEVICE_WINDOW_MS = 15 * MINUTE_MS;
export const LOGIN_EMAIL_LIMIT = 20;
export const LOGIN_EMAIL_WINDOW_MS = 60 * MINUTE_MS;
export const LOGIN_BLOCK_MS = 15 * MINUTE_MS;
export const EMAIL_RESEND_INTERVAL_MS = MINUTE_MS;
/** Wrong current passwords when changing the password (specs/009-user-profile research R9). */
export const PASSWORD_CHANGE_LIMIT = 5;
export const PASSWORD_CHANGE_WINDOW_MS = 15 * MINUTE_MS;
/**
 * Requests from one device (specs/020-roles-security-hardening FR-015–FR-017, research R3): set far
 * above normal use, so only scripted guessing or email flooding reaches them.
 */
export const SIGN_UP_DEVICE_LIMIT = 5;
export const SIGN_UP_WINDOW_MS = 60 * MINUTE_MS;
export const RESET_REQUEST_DEVICE_LIMIT = 5;
export const RESET_REQUEST_WINDOW_MS = 15 * MINUTE_MS;
export const RESEND_REQUEST_DEVICE_LIMIT = 5;
export const RESEND_REQUEST_WINDOW_MS = 15 * MINUTE_MS;
/** Google login starts from one device (specs/021-google-login FR-018). */
export const GOOGLE_LOGIN_DEVICE_LIMIT = 20;
export const GOOGLE_LOGIN_WINDOW_MS = 15 * MINUTE_MS;

/** Failures counted for one rule inside its window, and the newest of them. */
export type FailureCount = {
  count: number;
  newestAt: Date | null;
};

export type ThrottleDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

function secondsUntil(until: number, now: Date): number {
  return Math.max(1, Math.ceil((until - now.getTime()) / 1000));
}

/** Remaining block in ms for one rule, or 0 when it doesn't block. */
function remainingBlockMs(failures: FailureCount, limit: number, now: Date): number {
  if (failures.count < limit || failures.newestAt === null) return 0;
  const blockedUntil = failures.newestAt.getTime() + LOGIN_BLOCK_MS;
  return Math.max(0, blockedUntil - now.getTime());
}

/**
 * Login is refused while a rule's count is at or above its limit and less than 15 minutes have
 * passed since its newest counted failure. When both rules block, the longer wait wins.
 * `deviceFailures` must be counted over the last 15 minutes and `emailFailures` over the last hour.
 */
export function decideLogin({
  deviceFailures,
  emailFailures,
  now,
}: {
  deviceFailures: FailureCount;
  emailFailures: FailureCount;
  now: Date;
}): ThrottleDecision {
  const waitMs = Math.max(
    remainingBlockMs(deviceFailures, LOGIN_DEVICE_LIMIT, now),
    remainingBlockMs(emailFailures, LOGIN_EMAIL_LIMIT, now),
  );
  if (waitMs <= 0) return { allowed: true };
  return { allowed: false, retryAfterSeconds: secondsUntil(now.getTime() + waitMs, now) };
}

/**
 * Changing the password is refused after 5 wrong current passwords for the account within 15
 * minutes, until 15 minutes after the newest one (specs/009-user-profile research R9, FR-022).
 * `failures` must be counted over the last 15 minutes.
 */
export function decidePasswordChange({ failures, now }: { failures: FailureCount; now: Date }): ThrottleDecision {
  const waitMs = remainingBlockMs(failures, PASSWORD_CHANGE_LIMIT, now);
  if (waitMs <= 0) return { allowed: true };
  return { allowed: false, retryAfterSeconds: secondsUntil(now.getTime() + waitMs, now) };
}

/** One verification or reset email per address every 60 seconds (FR-010, FR-024). */
export function decideEmailSend({
  lastSentAt,
  now,
}: {
  lastSentAt: Date | null;
  now: Date;
}): ThrottleDecision {
  if (lastSentAt === null) return { allowed: true };
  const allowedAt = lastSentAt.getTime() + EMAIL_RESEND_INTERVAL_MS;
  if (now.getTime() >= allowedAt) return { allowed: true };
  return { allowed: false, retryAfterSeconds: secondsUntil(allowedAt, now) };
}

/**
 * A sliding-window limit (specs/020 research R3): refused while `limit` or more events fall inside
 * the window, until the oldest of the newest `limit` events leaves it. `recent` holds event times,
 * newest first; events outside the window are ignored.
 */
export function decideWindowLimit({
  recent,
  limit,
  windowMs,
  now,
}: {
  recent: readonly Date[];
  limit: number;
  windowMs: number;
  now: Date;
}): ThrottleDecision {
  const windowStart = now.getTime() - windowMs;
  const inside = recent.filter((at) => at.getTime() > windowStart).slice(0, limit);
  if (inside.length < limit) return { allowed: true };
  const oldest = inside[inside.length - 1];
  return { allowed: false, retryAfterSeconds: secondsUntil(oldest.getTime() + windowMs, now) };
}

/** Allowed only when every decision allows; otherwise the longest wait (contracts/rate-limits.md). */
export function longestWait(...decisions: ThrottleDecision[]): ThrottleDecision {
  let waitSeconds = 0;
  for (const decision of decisions) {
    if (!decision.allowed) waitSeconds = Math.max(waitSeconds, decision.retryAfterSeconds);
  }
  return waitSeconds > 0 ? { allowed: false, retryAfterSeconds: waitSeconds } : { allowed: true };
}

/**
 * The message for a refused email request (contracts/rate-limits.md): waits up to the 60-second
 * per-address interval keep the seconds countdown; longer device waits say minutes. Both are shown
 * for every address, so neither reveals an account.
 */
export function emailWaitError(retryAfterSeconds: number): "resendTooSoon" | "tooManyAttempts" {
  return retryAfterSeconds * 1000 <= EMAIL_RESEND_INTERVAL_MS ? "resendTooSoon" : "tooManyAttempts";
}

/** Whole minutes shown to the user for a login block, always at least 1. */
export function retryAfterMinutes(retryAfterSeconds: number): number {
  return Math.max(1, Math.ceil(retryAfterSeconds / 60));
}
