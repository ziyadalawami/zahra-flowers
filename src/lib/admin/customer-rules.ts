import { z } from "zod";

/**
 * Rules for the admin customer list (specs/019-admin-customers-formatting FR-004–FR-010,
 * research R2, R3, data-model.md). Pure, so they can be unit-tested.
 */

export const CUSTOMERS_PER_PAGE = 25;
export const MAX_CUSTOMER_QUERY_LENGTH = 100;

/** `joined` is the default and is left out of URLs (contracts/routes.md). */
export const CUSTOMER_SORTS = ["joined", "orders", "spent"] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

/**
 * Whether an order's total counts toward "total spent" (FR-006, clarification Q1): money the store
 * received and kept. A cash order is Paid once delivered and a card order once paid; a refunded
 * card order keeps `PAID` with `refund_state = REFUNDED`.
 *
 * | Order                                        | Spent |
 * |----------------------------------------------|-------|
 * | Unpaid (cash before delivery, card unpaid)   | no    |
 * | Failed card payment                          | no    |
 * | Paid, any status, refund none or needed      | yes   |
 * | Paid, cancelled and marked refunded          | no    |
 *
 * `customer-admin-store.ts` states the same rule in SQL.
 */
export function countsAsSpent(order: { paymentStatus: string; refundState: string }): boolean {
  return order.paymentStatus === "PAID" && order.refundState !== "REFUNDED";
}

/** The `LIKE` escape character. Not a backslash: Prisma's SQL tag drops backslashes from the query text. */
export const LIKE_ESCAPE = "!";

/** Escapes `!`, `%` and `_` so typed text matches literally in `ILIKE … ESCAPE '!'` (research R3). */
export function escapeLike(text: string): string {
  return text.replace(/[!%_]/g, (character) => `${LIKE_ESCAPE}${character}`);
}

/** The first value of a query param that may repeat. */
const firstValue = (value: unknown) => (Array.isArray(value) ? value[0] : value);

export type CustomerListQuery = {
  /** The search text to use, trimmed; absent when empty or too long. */
  q?: string;
  /** The typed text to show back in the search field (trimmed), even when refused. */
  rawQ?: string;
  queryError?: "queryTooLong";
  sort: CustomerSort;
  page: number;
};

const rawSchema = z.object({
  q: z.preprocess(firstValue, z.string().optional().catch(undefined)),
  sort: z.preprocess(firstValue, z.enum(CUSTOMER_SORTS).catch("joined").default("joined")),
  page: z.preprocess(firstValue, z.coerce.number().int().min(1).catch(1).default(1)),
});

/**
 * The customer list's query string (data-model.md "Customer list query"). Invalid `sort` and `page`
 * fall back to their defaults; a search over 100 characters is refused and the full list shown.
 */
export const customerListQuerySchema = rawSchema.transform((raw): CustomerListQuery => {
  const text = raw.q?.trim() ?? "";
  const base = { sort: raw.sort, page: raw.page };
  if (text === "") return base;
  if (text.length > MAX_CUSTOMER_QUERY_LENGTH) return { ...base, rawQ: text, queryError: "queryTooLong" };
  return { ...base, q: text, rawQ: text };
});
