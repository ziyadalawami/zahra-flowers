import "server-only";
import { createHmac } from "node:crypto";
import { AuthThrottleKind } from "../../../generated/prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import {
  GOOGLE_LOGIN_DEVICE_LIMIT,
  GOOGLE_LOGIN_WINDOW_MS,
  RESEND_REQUEST_DEVICE_LIMIT,
  RESEND_REQUEST_WINDOW_MS,
  RESET_REQUEST_DEVICE_LIMIT,
  RESET_REQUEST_WINDOW_MS,
  SIGN_UP_DEVICE_LIMIT,
  SIGN_UP_WINDOW_MS,
  decideWindowLimit,
  LOGIN_DEVICE_WINDOW_MS,
  LOGIN_EMAIL_WINDOW_MS,
  PASSWORD_CHANGE_WINDOW_MS,
  decideEmailSend,
  decideLogin,
  decidePasswordChange,
  type FailureCount,
  type ThrottleDecision,
} from "./throttle";

const RETENTION_MS = 24 * 60 * 60 * 1000;

export type EmailThrottleKind = "VERIFICATION_EMAIL" | "RESET_EMAIL";

/**
 * Keyed hashes, so the table holds no readable personal data (research R6, data-model.md).
 * The prefix keeps email and IP hashes from ever colliding.
 */
function keyedHash(prefix: string, value: string): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(`${prefix}:${value}`).digest("hex");
}

export function emailKey(email: string): string {
  return keyedHash("email", email.trim().toLowerCase());
}

export function deviceKey(ip: string): string {
  return keyedHash("ip", ip);
}

/** The client IP: the first `x-forwarded-for` entry, which Vercel sets and overwrites (R6). */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

async function countFailures(where: {
  kind?: AuthThrottleKind;
  deviceKey?: string;
  emailKey?: string;
  since: Date;
}): Promise<FailureCount> {
  const filter = {
    kind: where.kind ?? AuthThrottleKind.LOGIN_FAILURE,
    createdAt: { gt: where.since },
    ...(where.deviceKey ? { deviceKey: where.deviceKey } : { emailKey: where.emailKey }),
  };
  const [count, newest] = await Promise.all([
    prisma.authThrottleEvent.count({ where: filter }),
    prisma.authThrottleEvent.findFirst({
      where: filter,
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  return { count, newestAt: newest?.createdAt ?? null };
}

/** Runs before the password check, so refused attempts are never recorded (data-model.md). */
export async function checkLogin(email: string, ip: string): Promise<ThrottleDecision> {
  const now = new Date();
  const [deviceFailures, emailFailures] = await Promise.all([
    countFailures({
      deviceKey: deviceKey(ip),
      since: new Date(now.getTime() - LOGIN_DEVICE_WINDOW_MS),
    }),
    countFailures({
      emailKey: emailKey(email),
      since: new Date(now.getTime() - LOGIN_EMAIL_WINDOW_MS),
    }),
  ]);
  return decideLogin({ deviceFailures, emailFailures, now });
}

async function deleteExpiredEvents(): Promise<void> {
  await prisma.authThrottleEvent.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - RETENTION_MS) } },
  });
}

export async function recordLoginFailure(email: string, ip: string): Promise<void> {
  await prisma.authThrottleEvent.create({
    data: {
      kind: AuthThrottleKind.LOGIN_FAILURE,
      emailKey: emailKey(email),
      deviceKey: deviceKey(ip),
    },
  });
  await deleteExpiredEvents();
}

/** Checked for every address, whether or not it has an account (FR-035). */
export async function checkEmailSend(
  kind: EmailThrottleKind,
  email: string,
): Promise<ThrottleDecision> {
  const newest = await prisma.authThrottleEvent.findFirst({
    where: { kind: AuthThrottleKind[kind], emailKey: emailKey(email) },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  return decideEmailSend({ lastSentAt: newest?.createdAt ?? null, now: new Date() });
}

/** Recorded only after a successful send, so a failed send doesn't start the wait. */
export async function recordEmailSent(kind: EmailThrottleKind, email: string): Promise<void> {
  await prisma.authThrottleEvent.create({
    data: { kind: AuthThrottleKind[kind], emailKey: emailKey(email) },
  });
  await deleteExpiredEvents();
}

/**
 * Wrong current passwords on the account page (specs/009-user-profile research R9). Keyed by the
 * account's email hash; checked before the password is tried, so refused attempts aren't counted.
 */
export async function checkPasswordChange(email: string): Promise<ThrottleDecision> {
  const now = new Date();
  const failures = await countFailures({
    kind: AuthThrottleKind.PASSWORD_CHANGE_FAILURE,
    emailKey: emailKey(email),
    since: new Date(now.getTime() - PASSWORD_CHANGE_WINDOW_MS),
  });
  return decidePasswordChange({ failures, now });
}

export async function recordPasswordChangeFailure(email: string): Promise<void> {
  await prisma.authThrottleEvent.create({
    data: { kind: AuthThrottleKind.PASSWORD_CHANGE_FAILURE, emailKey: emailKey(email) },
  });
  await deleteExpiredEvents();
}

/** Requests counted per device (specs/020-roles-security-hardening FR-015–FR-017, research R3). */
export type DeviceRequestKind = "SIGN_UP_REQUEST" | "RESET_REQUEST" | "VERIFICATION_REQUEST" | "GOOGLE_LOGIN_REQUEST";

const DEVICE_REQUEST_RULES: Record<DeviceRequestKind, { limit: number; windowMs: number }> = {
  SIGN_UP_REQUEST: { limit: SIGN_UP_DEVICE_LIMIT, windowMs: SIGN_UP_WINDOW_MS },
  RESET_REQUEST: { limit: RESET_REQUEST_DEVICE_LIMIT, windowMs: RESET_REQUEST_WINDOW_MS },
  VERIFICATION_REQUEST: { limit: RESEND_REQUEST_DEVICE_LIMIT, windowMs: RESEND_REQUEST_WINDOW_MS },
  GOOGLE_LOGIN_REQUEST: { limit: GOOGLE_LOGIN_DEVICE_LIMIT, windowMs: GOOGLE_LOGIN_WINDOW_MS },
};

/** Checked before the request is recorded, so a refused request never extends the wait. */
export async function checkDeviceRequests(kind: DeviceRequestKind, ip: string): Promise<ThrottleDecision> {
  const { limit, windowMs } = DEVICE_REQUEST_RULES[kind];
  const now = new Date();
  const rows = await prisma.authThrottleEvent.findMany({
    where: {
      kind: AuthThrottleKind[kind],
      deviceKey: deviceKey(ip),
      createdAt: { gt: new Date(now.getTime() - windowMs) },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { createdAt: true },
  });
  return decideWindowLimit({ recent: rows.map((row) => row.createdAt), limit, windowMs, now });
}

/**
 * Records one accepted request before any account lookup or email, for every address alike, so
 * the next answer never depends on whether an account exists (FR-019). A Google login start has
 * no email (specs/021-google-login research R9): its `emailKey` is left empty.
 */
export async function recordDeviceRequest(kind: DeviceRequestKind, email: string | undefined, ip: string): Promise<void> {
  await prisma.authThrottleEvent.create({
    data: { kind: AuthThrottleKind[kind], emailKey: email === undefined ? "" : emailKey(email), deviceKey: deviceKey(ip) },
  });
  await deleteExpiredEvents();
}
