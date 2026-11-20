import { describe, expect, it } from "vitest";
import {
  decideEmailSend,
  decideLogin,
  decidePasswordChange,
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
