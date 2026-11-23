import "server-only";
import type { Prisma } from "../../../generated/prisma/client";
import { isUniqueConstraintError } from "@/lib/auth/error-mapping";
import { isoDateToUtcDate, utcDateToIsoDate, type IsoDate } from "@/lib/checkout/delivery-date";
import { prisma } from "@/lib/db";
import { couponStatus, type CouponKindValue, type CouponStatus } from "./coupon-rules";
import { COUPONS_PER_PAGE, type CouponInput, type CouponListQuery } from "./coupon-schemas";
import { couponUseWhere, storeToday } from "./coupon-store";

/**
 * Staff reads and writes for coupons (specs/018-discount-coupons contracts/routes.md "Admin
 * pages", research R11). Use counts follow `couponUseWhere`, the rule checkout uses (R2). Every
 * write is guarded by `version`, so an edit made from an old page is refused (FR-023).
 */

export type AdminCouponRow = {
  id: string;
  code: string;
  kind: CouponKindValue;
  percent: number | null;
  amountMinor: number | null;
  maxDiscountMinor: number | null;
  minOrderMinor: number | null;
  expiresOn: IsoDate;
  usageLimit: number;
  perCustomerLimit: number;
  enabled: boolean;
  version: number;
  uses: number;
  status: CouponStatus;
};

export type AdminCouponDetail = AdminCouponRow & {
  /** Any order at all, cancelled included: code and kind are then fixed (FR-021). */
  hasOrders: boolean;
};

const ROW_SELECT = {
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
  version: true,
} as const;

type RawRow = Prisma.CouponGetPayload<{ select: typeof ROW_SELECT }>;

function toRow(row: RawRow, uses: number, today: IsoDate): AdminCouponRow {
  const expiresOn = utcDateToIsoDate(row.expiresOn);
  return {
    ...row,
    expiresOn,
    uses,
    status: couponStatus({ enabled: row.enabled, expiresOn, usageLimit: row.usageLimit, uses, today }),
  };
}

async function usesByCoupon(couponIds: string[], now: Date): Promise<Map<string, number>> {
  if (couponIds.length === 0) return new Map();
  const groups = await prisma.order.groupBy({
    by: ["couponId"],
    where: { couponId: { in: couponIds }, ...couponUseWhere(now) },
    _count: { _all: true },
  });
  return new Map(groups.map((group) => [group.couponId ?? "", group._count._all]));
}

/**
 * The list, newest first, 25 a page. Coupons are few, so the status (derived from the use
 * count) is filtered in memory after counting.
 */
export async function listCoupons(
  query: CouponListQuery,
  now = new Date(),
): Promise<{ rows: AdminCouponRow[]; page: number; pageCount: number; total: number }> {
  const raw = await prisma.coupon.findMany({
    where: query.q ? { code: { startsWith: query.q } } : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: ROW_SELECT,
  });
  const today = storeToday(now);
  const uses = await usesByCoupon(
    raw.map((row) => row.id),
    now,
  );
  const all = raw
    .map((row) => toRow(row, uses.get(row.id) ?? 0, today))
    .filter((row) => !query.status || row.status === query.status);
  const pageCount = Math.max(1, Math.ceil(all.length / COUPONS_PER_PAGE));
  const page = Math.min(query.page, pageCount);
  return {
    rows: all.slice((page - 1) * COUPONS_PER_PAGE, page * COUPONS_PER_PAGE),
    page,
    pageCount,
    total: all.length,
  };
}

export async function readCoupon(id: string, now = new Date()): Promise<AdminCouponDetail | null> {
  const row = await prisma.coupon.findUnique({ where: { id }, select: ROW_SELECT });
  if (!row) return null;
  const [uses, anyOrder] = await Promise.all([
    prisma.order.count({ where: { couponId: id, ...couponUseWhere(now) } }),
    prisma.order.findFirst({ where: { couponId: id }, select: { id: true } }),
  ]);
  return { ...toRow(row, uses, storeToday(now)), hasOrders: anyOrder !== null };
}

function columns(input: CouponInput) {
  return {
    code: input.code,
    kind: input.kind,
    percent: input.percent,
    amountMinor: input.amountMinor,
    maxDiscountMinor: input.maxDiscountMinor,
    minOrderMinor: input.minOrderMinor,
    expiresOn: isoDateToUtcDate(input.expiresOn),
    usageLimit: input.usageLimit,
    perCustomerLimit: input.perCustomerLimit,
  };
}

export type CreateCouponResult = { ok: true; id: string } | { ok: false; error: "codeTaken" };

export async function createCoupon(input: CouponInput): Promise<CreateCouponResult> {
  try {
    const row = await prisma.coupon.create({ data: columns(input), select: { id: true } });
    return { ok: true, id: row.id };
  } catch (error) {
    if (isUniqueConstraintError(error)) return { ok: false, error: "codeTaken" };
    throw error;
  }
}

export type UpdateCouponResult =
  | { ok: true }
  | { ok: false; error: "codeTaken" | "lockedWhenUsed" | "stale" | "missing" };

/**
 * Saves an edit made from `version` (FR-020–FR-023). Once any order has the coupon, its code and
 * kind can't change. The check and the write share a transaction that locks the coupon row, so an
 * order placed meanwhile (which locks the same row) is seen.
 */
export async function updateCoupon(id: string, version: number, input: CouponInput): Promise<UpdateCouponResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "coupons" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.coupon.findUnique({ where: { id }, select: { code: true, kind: true, version: true } });
      if (!current) return { ok: false, error: "missing" } as const;
      if (current.version !== version) return { ok: false, error: "stale" } as const;
      if (current.code !== input.code || current.kind !== input.kind) {
        const used = await tx.order.findFirst({ where: { couponId: id }, select: { id: true } });
        if (used) return { ok: false, error: "lockedWhenUsed" } as const;
      }
      const updated = await tx.coupon.updateMany({
        where: { id, version },
        data: { ...columns(input), version: { increment: 1 } },
      });
      return updated.count === 1 ? ({ ok: true } as const) : ({ ok: false, error: "stale" } as const);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) return { ok: false, error: "codeTaken" };
    throw error;
  }
}

/** Disables or enables a coupon (FR-020); `false` when the page was out of date. */
export async function setCouponEnabled(id: string, version: number, enabled: boolean): Promise<boolean> {
  const updated = await prisma.coupon.updateMany({
    where: { id, version },
    data: { enabled, version: { increment: 1 } },
  });
  return updated.count === 1;
}
