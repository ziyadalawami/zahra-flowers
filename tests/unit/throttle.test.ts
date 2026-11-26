import { describe, expect, it } from "vitest";
import {
  decideEmailSend,
  decideLogin,
  decidePasswordChange,
  decideWindowLimit,
  emailWaitError,
  GOOGLE_LOGIN_DEVICE_LIMIT,
  GOOGLE_LOGIN_WINDOW_MS,
  longestWait,
  retryAfterMinutes,
  type FailureCount,
} from "@/lib/auth/throttle";

const NOW = new Date("2026-11-14T12:00:00Z");
const NONE: FailureCount = { count: 0, newestAt: null };

function secondsAgo(seconds: number): Date {
  return new Date(NOW.getTime() - seconds * 1000);
}

describe("decideLogin, per device (FR-015)", () => {
  it("allows 4 failures in 15 minutes", () => {
    expect(
      decideLogin({ deviceFailures: { count: 4, newestAt: secondsAgo(10) }, emailFailures: NONE, now: NOW }),
    ).toEqual({ allowed: true });
  });

  it("blocks at 5 failures for 15 minutes after the newest one", () => {
    expect(
      decideLogin({ deviceFailures: { count: 5, newestAt: secondsAgo(0) }, emailFailures: NONE, now: NOW }),
    ).toEqual({ allowed: false, retryAfterSeconds: 900 });
  });

  it("counts the block from the newest failure", () => {
    expect(
      decideLogin({ deviceFailures: { count: 5, newestAt: secondsAgo(600) }, emailFailures: NONE, now: NOW }),
    ).toEqual({ allowed: false, retryAfterSeconds: 300 });
  });

  it("ends the block exactly 15 minutes after the newest failure", () => {
    expect(
      decideLogin({ deviceFailures: { count: 5, newestAt: secondsAgo(900) }, emailFailures: NONE, now: NOW }),
    ).toEqual({ allowed: true });
  });
});

describe("decideLogin, per email (FR-015)", () => {
  it("allows 19 failures in an hour", () => {
    expect(
      decideLogin({ deviceFailures: NONE, emailFailures: { count: 19, newestAt: secondsAgo(1) }, now: NOW }),
    ).toEqual({ allowed: true });
  });

  it("blocks at 20 failures", () => {
    expect(
      decideLogin({ deviceFailures: NONE, emailFailures: { count: 20, newestAt: secondsAgo(60) }, now: NOW }),
    ).toEqual({ allowed: false, retryAfterSeconds: 840 });
  });
});

describe("decideLogin, both rules", () => {
  it("uses the longer wait", () => {
    expect(
      decideLogin({
        deviceFailures: { count: 5, newestAt: secondsAgo(800) },
        emailFailures: { count: 20, newestAt: secondsAgo(100) },
        now: NOW,
      }),
    ).toEqual({ allowed: false, retryAfterSeconds: 800 });
  });

  it("rounds partial seconds up", () => {
    const newestAt = new Date(NOW.getTime() - 899_500);
    expect(
      decideLogin({ deviceFailures: { count: 5, newestAt }, emailFailures: NONE, now: NOW }),
    ).toEqual({ allowed: false, retryAfterSeconds: 1 });
  });
});

describe("decideEmailSend (FR-010, FR-024)", () => {
  it("allows the first email", () => {
    expect(decideEmailSend({ lastSentAt: null, now: NOW })).toEqual({ allowed: true });
  });

  it("blocks at 59 seconds and says how long to wait", () => {
    expect(decideEmailSend({ lastSentAt: secondsAgo(59), now: NOW })).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    });
    expect(decideEmailSend({ lastSentAt: secondsAgo(0), now: NOW })).toEqual({
      allowed: false,
      retryAfterSeconds: 60,
    });
  });

  it("allows another email at 60 seconds", () => {
    expect(decideEmailSend({ lastSentAt: secondsAgo(60), now: NOW })).toEqual({ allowed: true });
  });
});

describe("retryAfterMinutes", () => {
  it("rounds up to whole minutes, at least 1", () => {
    expect(retryAfterMinutes(900)).toBe(15);
    expect(retryAfterMinutes(841)).toBe(15);
    expect(retryAfterMinutes(1)).toBe(1);
  });
});

describe("decidePasswordChange (specs/009-user-profile research R9)", () => {
  it("allows 4 wrong current passwords", () => {
    expect(decidePasswordChange({ failures: { count: 4, newestAt: secondsAgo(5) }, now: NOW })).toEqual({ allowed: true });
  });

  it("refuses at 5, counting 15 minutes from the newest failure", () => {
    expect(decidePasswordChange({ failures: { count: 5, newestAt: secondsAgo(60) }, now: NOW })).toEqual({
      allowed: false,
      retryAfterSeconds: 840,
    });
  });

  it("allows again once 15 minutes have passed", () => {
    expect(decidePasswordChange({ failures: { count: 5, newestAt: secondsAgo(900) }, now: NOW })).toEqual({ allowed: true });
  });
});

// specs/020-roles-security-hardening FR-015–FR-018, research R3, contracts/rate-limits.md.
describe("decideWindowLimit (sliding window)", () => {
  const HOUR_MS = 60 * 60 * 1000;
  /** `count` events, the newest `newestSecondsAgo` seconds ago and one second apart, newest first. */
  function events(count: number, newestSecondsAgo = 10): Date[] {
    return Array.from({ length: count }, (_, index) => secondsAgo(newestSecondsAgo + index));
  }

  it("allows one less than the limit", () => {
    expect(decideWindowLimit({ recent: events(4), limit: 5, windowMs: HOUR_MS, now: NOW })).toEqual({ allowed: true });
  });

  it("refuses at the limit until the oldest of the newest `limit` events leaves the window", () => {
    // Events 10–14 s old: the 14 s one leaves the hour in 3600 − 14 s.
    expect(decideWindowLimit({ recent: events(5), limit: 5, windowMs: HOUR_MS, now: NOW })).toEqual({
      allowed: false,
      retryAfterSeconds: 3600 - 14,
    });
  });

  it("only counts the newest `limit` events when given more", () => {
    expect(decideWindowLimit({ recent: events(8), limit: 5, windowMs: HOUR_MS, now: NOW })).toEqual({
      allowed: false,
      retryAfterSeconds: 3600 - 14,
    });
  });

  it("allows again once the oldest counted event is outside the window", () => {
    expect(decideWindowLimit({ recent: events(5, 3600 - 4), limit: 5, windowMs: HOUR_MS, now: NOW })).toEqual({
      allowed: true,
    });
  });

  it("never asks for less than one second", () => {
    const recent = [secondsAgo(1), secondsAgo(2), new Date(NOW.getTime() - HOUR_MS + 1)];
    expect(decideWindowLimit({ recent, limit: 3, windowMs: HOUR_MS, now: NOW })).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    });
  });
});

describe("Google login starts (specs/021-google-login FR-018)", () => {
  it("allows 20 starts per device in 15 minutes", () => {
    expect(GOOGLE_LOGIN_DEVICE_LIMIT).toBe(20);
    expect(GOOGLE_LOGIN_WINDOW_MS).toBe(15 * 60 * 1000);
  });
});

describe("longestWait", () => {
  it("allows when every decision allows", () => {
    expect(longestWait({ allowed: true }, { allowed: true })).toEqual({ allowed: true });
  });

  it("returns the longest refusal", () => {
    expect(
      longestWait({ allowed: false, retryAfterSeconds: 30 }, { allowed: true }, { allowed: false, retryAfterSeconds: 840 }),
    ).toEqual({ allowed: false, retryAfterSeconds: 840 });
  });
});

describe("emailWaitError", () => {
  it("keeps the seconds countdown up to the 60-second interval and says minutes beyond it", () => {
    expect(emailWaitError(1)).toBe("resendTooSoon");
    expect(emailWaitError(60)).toBe("resendTooSoon");
    expect(emailWaitError(61)).toBe("tooManyAttempts");
    expect(emailWaitError(840)).toBe("tooManyAttempts");
  });
});
