import "server-only";
import { z } from "zod";
import { Prisma } from "../../../generated/prisma/client";
import type { AppLocale } from "@/i18n/routing";
import { countStockLevels } from "@/lib/admin/product-store";
import { localizeName } from "@/lib/catalog/localize";
import { LOW_STOCK_THRESHOLD } from "@/lib/catalog/stock-rules";
import { isoDateToUtcDate, utcDateToIsoDate } from "@/lib/checkout/delivery-date";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import type { DashboardPeriod } from "./dashboard-period";
import {
  averageOrderMinor,
  DASHBOARD_LIST_LIMIT,
  fillDays,
  fillStatuses,
  rankTopProducts,
  type DayCount,
  type StatusCount,
  type TopProduct,
} from "./dashboard-rules";

/**
 * The admin dashboard's reads (specs/022-admin-dashboard research R2, R3, contracts/statistics.md).
 * Read-only and not scoped to a user: only call them after `requireAdmin`, and after
 * `sweepOverduePayments` (FR-020). Never cached.
 *
 * Sales are orders that are Paid and not Cancelled, counted on the store day of `paid_at` (research
 * R1); they match the partial index `orders_sales_paid_at_idx`. Raw SQL is used only where Prisma
 * can't express the store-midnight bounds or the grouped sums; every value is a parameter
 * (constitution VI).
 */

export type SalesSummary = { salesMinor: number; paidOrders: number; averageMinor: number };
export type StockAlert = { productId: string; name: string; stock: number };
export type StockAlerts = { alerts: StockAlert[]; outOfStock: number; lowStock: number };
export type { DayCount, StatusCount, TopProduct };

/**
 * Store midnight at the start of `from` and after `to`, as the UTC timestamps Prisma stores in
 * `timestamp(3)` columns. PostgreSQL converts the zone exactly, daylight saving included (R2).
 */
function storeBounds(period: DashboardPeriod): { start: Prisma.Sql; end: Prisma.Sql } {
  const zone = env.STORE_TIME_ZONE;
  return {
    start: Prisma.sql`((${period.from}::date)::timestamp AT TIME ZONE ${zone}) AT TIME ZONE 'UTC'`,
    end: Prisma.sql`((${period.to}::date + 1)::timestamp AT TIME ZONE ${zone}) AT TIME ZONE 'UTC'`,
  };
}

/** The sale filter on `orders o` for the period (FR-006, FR-007). */
function salesWhere(period: DashboardPeriod): Prisma.Sql {
  const { start, end } = storeBounds(period);
  return Prisma.sql`o."payment_status" = 'PAID' AND o."status" <> 'CANCELLED'
    AND o."paid_at" >= ${start} AND o."paid_at" < ${end}`;
}

const count = z
  .union([z.bigint(), z.number(), z.string(), z.null()])
  .transform((value) => Number(value ?? 0))
  .refine((value) => Number.isSafeInteger(value) && value >= 0);

/** `placed_on_store_date` bounds for Prisma (a `@db.Date` column). */
function placedOnWhere(period: DashboardPeriod) {
  return { gte: isoDateToUtcDate(period.from), lte: isoDateToUtcDate(period.to) };
}

/** Total sales, paid orders and average order value (FR-008–FR-010). */
export async function readSalesSummary(period: DashboardPeriod): Promise<SalesSummary> {
  const rows = await prisma.$queryRaw<unknown[]>`
    SELECT COUNT(*)::bigint AS "orders", COALESCE(SUM(o."total_minor"), 0)::bigint AS "sales"
    FROM "orders" o
    WHERE ${salesWhere(period)}`;
  const row = z.object({ orders: count, sales: count }).parse(rows[0]);
  return { salesMinor: row.sales, paidOrders: row.orders, averageMinor: averageOrderMinor(row.sales, row.orders) };
}

/** Customer accounts created in the period; staff accounts don't count (FR-011). */
export async function countNewCustomers(period: DashboardPeriod): Promise<number> {
  const { start, end } = storeBounds(period);
  const rows = await prisma.$queryRaw<unknown[]>`
    SELECT COUNT(*)::bigint AS "customers"
    FROM "users" u
    WHERE u."is_admin" = false AND u."created_at" >= ${start} AND u."created_at" < ${end}`;
  return z.object({ customers: count }).parse(rows[0]).customers;
}

/** Orders placed on each day, paid or not, cancelled ones left out (FR-012). */
export async function countOrdersPerDay(period: DashboardPeriod): Promise<DayCount[]> {
  const groups = await prisma.order.groupBy({
    by: ["placedOnStoreDate"],
    where: { status: { not: "CANCELLED" }, placedOnStoreDate: placedOnWhere(period) },
    _count: { _all: true },
  });
  return fillDays(
    period.days,
    groups.map((group) => ({ date: utcDateToIsoDate(group.placedOnStoreDate), orders: group._count._all })),
  );
}

/** Orders placed in the period, per status, all five shown (FR-015). */
export async function countOrdersByStatus(period: DashboardPeriod): Promise<StatusCount[]> {
  const groups = await prisma.order.groupBy({
    by: ["status"],
    where: { placedOnStoreDate: placedOnWhere(period) },
    _count: { _all: true },
  });
  return fillStatuses(groups.map((group) => ({ status: group.status, orders: group._count._all })));
}

const topLineSchema = z.object({
  product_id: z.string().nullable(),
  name_en: z.string().nullable(),
  name_ar: z.string().nullable(),
  units: count,
  amount: count,
});

/**
 * The best sellers among the period's sales (FR-014, research R5): lines grouped by product, or by
 * the sold names once the product was deleted. Existing products show their current name.
 */
export async function readTopProducts(period: DashboardPeriod, locale: AppLocale): Promise<TopProduct[]> {
  // Lines of a deleted product are grouped by their sold names (so two deleted products stay
  // apart); for an existing product the sold name is only a fallback if it is deleted meanwhile.
  const rows = await prisma.$queryRaw<unknown[]>`
    SELECT i."product_id",
           MAX(i."name_en") AS "name_en",
           MAX(i."name_ar") AS "name_ar",
           SUM(i."quantity")::bigint AS "units",
           SUM(i."unit_price_minor"::bigint * i."quantity")::bigint AS "amount"
    FROM "order_items" i
    JOIN "orders" o ON o."id" = i."order_id"
    WHERE ${salesWhere(period)}
    GROUP BY i."product_id",
             CASE WHEN i."product_id" IS NULL THEN i."name_en" END,
             CASE WHEN i."product_id" IS NULL THEN i."name_ar" END`;
  const lines = rows.map((row) => topLineSchema.parse(row));
  const ids = lines.flatMap((line) => (line.product_id ? [line.product_id] : []));
  const products = ids.length
    ? await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, nameEn: true, nameAr: true } })
    : [];
  const current = new Map(products.map((product) => [product.id, product]));

  const named = lines.map((line): TopProduct => {
    const product = line.product_id ? current.get(line.product_id) : undefined;
    // A product deleted between the two reads falls back to the name it was sold with.
    const name = product
      ? localizeName(product, locale)
      : localizeName({ nameEn: line.name_en ?? "", nameAr: line.name_ar ?? "" }, locale);
    return { productId: product ? product.id : null, name, units: line.units, amountMinor: line.amount };
  });
  // Collation for sorting names, not formatting (019's helpers cover formatting).
  const collator = new Intl.Collator(locale);
  return rankTopProducts(named, collator.compare);
}

/**
 * Products out of stock or at or below the low-stock level, right now (FR-016): out of stock
 * first, then lowest stock, then catalog order; at most 10, with the totals for "view all".
 */
export async function readStockAlerts(locale: AppLocale): Promise<StockAlerts> {
  const [products, levels] = await Promise.all([
    prisma.product.findMany({
      where: { stock: { lte: LOW_STOCK_THRESHOLD } },
      orderBy: [{ stock: "asc" }, { position: "asc" }],
      take: DASHBOARD_LIST_LIMIT,
      select: { id: true, nameEn: true, nameAr: true, stock: true },
    }),
    countStockLevels(),
  ]);
  return {
    alerts: products.map((product) => ({
      productId: product.id,
      name: localizeName(product, locale),
      stock: product.stock,
    })),
    ...levels,
  };
}
