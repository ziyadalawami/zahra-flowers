import "server-only";
import { z } from "zod";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/db";
import { CUSTOMERS_PER_PAGE, escapeLike, type CustomerSort } from "./customer-rules";

/**
 * Customers as the admin panel reads them (specs/019-admin-customers-formatting FR-004–FR-012,
 * research R1, R2, data-model.md). Read-only. Not scoped to a user: only call it after
 * `requireAdmin`.
 *
 * Prisma's `orderBy` can't sort by a filtered sum ("Highest spending"), so the list is one
 * parameterized `$queryRaw` (constitution VI). Every value is a parameter; the `WHERE` and
 * `ORDER BY` variants are fixed fragments chosen by key, never built from user text.
 */

/**
 * Order count (every order) and total spent per user (FR-005, FR-006): orders that are Paid and
 * not marked refunded, the SQL twin of `countsAsSpent`. Shared by the list and the customer page,
 * so the two can never disagree (SC-002).
 */
const ORDER_SUMMARY = Prisma.sql`
  SELECT "user_id",
         COUNT(*)::bigint AS "order_count",
         COALESCE(SUM("total_minor") FILTER (WHERE "payment_status" = 'PAID' AND "refund_state" <> 'REFUNDED'), 0)::bigint AS "spent_minor"
  FROM "orders"
  GROUP BY "user_id"`;

const ORDER_BY: Record<CustomerSort, Prisma.Sql> = {
  joined: Prisma.sql`ORDER BY u."created_at" DESC, u."id" DESC`,
  orders: Prisma.sql`ORDER BY COALESCE(o."order_count", 0) DESC, u."created_at" DESC, u."id" DESC`,
  spent: Prisma.sql`ORDER BY COALESCE(o."spent_minor", 0) DESC, u."created_at" DESC, u."id" DESC`,
};

const safeCount = z
  .union([z.bigint(), z.number(), z.null()])
  .transform((value) => Number(value ?? 0))
  .refine((value) => Number.isSafeInteger(value) && value >= 0);

const rowSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  email_verified: z.boolean(),
  is_admin: z.boolean(),
  created_at: z.date(),
  order_count: safeCount,
  spent_minor: safeCount,
});

export type AdminCustomerRow = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  createdAt: Date;
  orderCount: number;
  spentMinor: number;
};

function toRow(raw: unknown): AdminCustomerRow {
  const row = rowSchema.parse(raw);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.email_verified,
    isAdmin: row.is_admin,
    createdAt: row.created_at,
    orderCount: row.order_count,
    spentMinor: row.spent_minor,
  };
}

/** Name or email contains the text, ignoring case (FR-009, research R3). */
function searchWhere(q: string | undefined): Prisma.Sql {
  if (!q) return Prisma.empty;
  const pattern = `%${escapeLike(q)}%`;
  // `!` is LIKE_ESCAPE in customer-rules.ts.
  return Prisma.sql`WHERE (u."name" ILIKE ${pattern} ESCAPE '!' OR u."email" ILIKE ${pattern} ESCAPE '!')`;
}

export type AdminCustomerListInput = { q?: string; sort: CustomerSort; page: number };

/** Every account matching the search, 25 per page; a page past the end shows the last one. */
export async function listAdminCustomers({ q, sort, page }: AdminCustomerListInput) {
  const where = searchWhere(q);
  const [{ total }] = await prisma.$queryRaw<{ total: bigint }[]>`
    SELECT COUNT(*)::bigint AS "total" FROM "users" u ${where}`;
  const count = Number(total);
  const pageCount = Math.max(1, Math.ceil(count / CUSTOMERS_PER_PAGE));
  const current = Math.min(page, pageCount);
  const rows = await prisma.$queryRaw<unknown[]>`
    SELECT u."id", u."name", u."email", u."email_verified", u."is_admin", u."created_at",
           o."order_count", o."spent_minor"
    FROM "users" u
    LEFT JOIN (${ORDER_SUMMARY}) o ON o."user_id" = u."id"
    ${where}
    ${ORDER_BY[sort]}
    LIMIT ${CUSTOMERS_PER_PAGE} OFFSET ${(current - 1) * CUSTOMERS_PER_PAGE}`;
  return { rows: rows.map(toRow), page: current, pageCount, total: count };
}

const detailSchema = z.object({ phone: z.string().nullable(), locale: z.string() });

export type AdminCustomerDetail = AdminCustomerRow & { phone: string | null; locale: string };

/**
 * One account with the same figures as its list row (FR-011). Only the listed fields: no
 * addresses, sessions or payment data (FR-022, clarification Q4). Null for an unknown id.
 */
export async function readAdminCustomer(userId: string): Promise<AdminCustomerDetail | null> {
  const rows = await prisma.$queryRaw<unknown[]>`
    SELECT u."id", u."name", u."email", u."email_verified", u."is_admin", u."created_at",
           u."phone", u."locale", o."order_count", o."spent_minor"
    FROM "users" u
    LEFT JOIN (${ORDER_SUMMARY}) o ON o."user_id" = u."id"
    WHERE u."id" = ${userId}`;
  if (rows.length === 0) return null;
  return { ...toRow(rows[0]), ...detailSchema.parse(rows[0]) };
}
