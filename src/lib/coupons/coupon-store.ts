import "server-only";
import { storeDateTime, utcDateToIsoDate, type IsoDate } from "@/lib/checkout/delivery-date";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import {
  COUPON_FAILURE_RETENTION_HOURS,
  COUPON_FAILURE_WINDOW_MINUTES,
  MAX_COUPON_DEVICE_FAILURES,
  MAX_COUPON_FAILURES,
  evaluateCoupon,
  type CouponEvaluation,
  type CouponForEvaluation,
  type CouponKindValue,
} from "./coupon-rules";

/**
 * Coupon reads shared by the checkout review page, `applyCouponAction` and `placeOrder`
 * (specs/018-discount-coupons research R2, R5, R9). Every use count goes through
 * `countCouponUses`, so all of them follow the same rule.
 */

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
type Db = Tx | typeof prisma;

const MINUTE_MS = 60 * 1000;

/** The store's calendar date now (FR-005: expiry is a store-calendar day). */
export function storeToday(now: Date): IsoDate {
  return storeDateTime(now, env.STORE_TIME_ZONE).date;
}

const COUPON_SELECT = {
  id: true,
  code: true,
  kind: true,
  percent: true,
  amountMinor: true,
  maxDiscountMinor: true,
  minOrderMinor: true,
  expiresOn: true,
  usageLimit: true,
  perCustomerLimit: true,
  enabled: true,
} as const;

export type CouponRecord = CouponForEvaluation & { id: string; code: string; kind: CouponKindValue };

function toRecord(row: {
  id: string;
  code: string;
  kind: CouponKindValue;
  percent: number | null;
  amountMinor: number | null;
  maxDiscountMinor: number | null;
  minOrderMinor: number | null;
  expiresOn: Date;
  usageLimit: number;
  perCustomerLimit: number;
  enabled: boolean;
}): CouponRecord {
  return { ...row, expiresOn: utcDateToIsoDate(row.expiresOn) };
}

export async function findCouponByCode(code: string, db: Db = prisma): Promise<CouponRecord | null> {
  const row = await db.coupon.findUnique({ where: { code }, select: COUPON_SELECT });
  return row ? toRecord(row) : null;
}

export async function findCouponById(id: string, db: Db = prisma): Promise<CouponRecord | null> {
  const row = await db.coupon.findUnique({ where: { id }, select: COUPON_SELECT });
  return row ? toRecord(row) : null;
}

/**
 * The Prisma form of `countsAsCouponUse` (research R2): not cancelled, and not an unpaid card
 * order whose payment deadline has passed, even before a sweep cancelled it.
 */
export function couponUseWhere(now: Date) {
  return {
    status: { not: "CANCELLED" as const },
    NOT: { paymentMethod: "CARD" as const, paymentStatus: { not: "PAID" as const }, paymentDeadline: { lt: now } },
  };
}

/** Uses by everyone and by one customer (FR-006). */
export async function countCouponUses({
  couponId,
  userId,
  now,
  db = prisma,
}: {
  couponId: string;
  userId: string;
  now: Date;
  db?: Db;
}): Promise<{ totalUses: number; customerUses: number }> {
  const where = { couponId, ...couponUseWhere(now) };
  const [totalUses, customerUses] = await Promise.all([
    db.order.count({ where }),
    db.order.count({ where: { ...where, userId } }),
  ]);
  return { totalUses, customerUses };
}

export type EvaluatedCoupon = { coupon: CouponRecord | null; evaluation: CouponEvaluation };

/** Evaluates a known coupon for a customer and a products subtotal (one path for every caller). */
export async function evaluateCouponRecord({
  coupon,
  userId,
  subtotalMinor,
  now,
  db = prisma,
}: {
  coupon: CouponRecord | null;
  userId: string;
  subtotalMinor: number;
  now: Date;
  db?: Db;
}): Promise<EvaluatedCoupon> {
  if (!coupon || !coupon.enabled) {
    return { coupon, evaluation: evaluateCoupon({ coupon, subtotalMinor, today: storeToday(now), totalUses: 0, customerUses: 0 }) };
  }
  const { totalUses, customerUses } = await countCouponUses({ couponId: coupon.id, userId, now, db });
  return {
    coupon,
    evaluation: evaluateCoupon({ coupon, subtotalMinor, today: storeToday(now), totalUses, customerUses }),
  };
}

export async function evaluateCouponById({
  couponId,
  userId,
  subtotalMinor,
  now,
  db = prisma,
}: {
  couponId: string;
  userId: string;
  subtotalMinor: number;
  now: Date;
  db?: Db;
}): Promise<EvaluatedCoupon> {
  const coupon = await findCouponById(couponId, db);
  return evaluateCouponRecord({ coupon, userId, subtotalMinor, now, db });
}

/** Sets or clears the coupon on this customer's current draft (research R5). */
export async function setDraftCoupon({
  userId,
  checkoutKey,
  couponId,
}: {
  userId: string;
  checkoutKey: string;
  couponId: string | null;
}): Promise<"ok" | "draftMissing"> {
  const { count } = await prisma.checkoutDraft.updateMany({ where: { userId, checkoutKey }, data: { couponId } });
  return count > 0 ? "ok" : "draftMissing";
}

/**
 * Times of the unsuccessful attempts in the last 15 minutes, newest first: the customer's (018
 * FR-010) and the device's across all accounts (020 FR-018, research R3). At most as many as each
 * limit needs.
 */
export async function recentCouponFailures(
  { userId, deviceKey }: { userId: string; deviceKey: string },
  now: Date,
): Promise<{ customerFailures: Date[]; deviceFailures: Date[] }> {
  const since = new Date(now.getTime() - COUPON_FAILURE_WINDOW_MINUTES * MINUTE_MS);
  const [customer, device] = await Promise.all([
    prisma.couponAttemptFailure.findMany({
      where: { userId, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: MAX_COUPON_FAILURES,
      select: { createdAt: true },
    }),
    prisma.couponAttemptFailure.findMany({
      where: { deviceKey, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: MAX_COUPON_DEVICE_FAILURES,
      select: { createdAt: true },
    }),
  ]);
  return {
    customerFailures: customer.map((row) => row.createdAt),
    deviceFailures: device.map((row) => row.createdAt),
  };
}

/** Records one unsuccessful attempt and drops every row older than a day (FR-021). */
export async function recordCouponFailure(
  { userId, deviceKey }: { userId: string; deviceKey: string },
  now: Date,
): Promise<void> {
  await prisma.$transaction([
    prisma.couponAttemptFailure.create({ data: { userId, deviceKey, createdAt: now } }),
    prisma.couponAttemptFailure.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - COUPON_FAILURE_RETENTION_HOURS * 60 * MINUTE_MS) } },
    }),
  ]);
}
