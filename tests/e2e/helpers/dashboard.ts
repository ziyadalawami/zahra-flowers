import { randomBytes, randomInt } from "node:crypto";
import { generateOrderNumber } from "../../../src/lib/checkout/order-rules";
import { sql } from "./users";

// specs/022-admin-dashboard research R12, contracts/statistics.md "Worked example": orders and
// accounts inserted with SQL into a private window of past days, so no other test's data falls
// inside it and parallel runs stay deterministic.
//
// Every inserted order has `stock_held = false`, so no status change returns units to products
// other tests use. Unpaid card orders have no payment deadline, so the page's own
// `sweepOverduePayments` leaves them alone, except an `overdue` one, which it cancels (FR-020).

const STORE_TIME_ZONE = process.env.STORE_TIME_ZONE ?? "Asia/Riyadh";
const CURRENCY = process.env.STORE_CURRENCY ?? "USD";

export type IsoDate = string;

function isoDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

/** 12:00 store time on a store date, as the UTC timestamp the columns hold (SQL fragment). */
const NOON = (param: string) => `(($${param}::date + time '12:00') at time zone '${STORE_TIME_ZONE}') at time zone 'UTC'`;

/**
 * `days` consecutive store dates in a random past year (2001–2020) that no order, payment or
 * account uses yet.
 */
export async function privateWindow(days: number): Promise<IsoDate[]> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const start = new Date(Date.UTC(2001 + randomInt(20), 0, 1 + randomInt(330)));
    const dates = Array.from({ length: days }, (_, index) => isoDate(new Date(start.getTime() + index * 86_400_000)));
    const first = dates[0];
    const last = dates[dates.length - 1];
    const [used] = await sql<{ used: boolean }>(
      `select exists (select 1 from orders where placed_on_store_date between $1::date and $2::date
                        or paid_at between $1::date - 1 and $2::date + 2)
           or exists (select 1 from users where created_at between $1::date - 1 and $2::date + 2) as used`,
      [first, last],
    );
    if (!used.used) return dates;
  }
  throw new Error("No free private window found");
}

export type DashboardLine = {
  productId: string | null;
  nameEn: string;
  nameAr: string;
  unitPriceMinor: number;
  quantity: number;
};

export type DashboardOrder = {
  userId: string;
  placedOn: IsoDate;
  /** Set for a paid order: the store day the payment succeeded (card) or the order was delivered (cash). */
  paidOn?: IsoDate;
  method: "CARD" | "CASH_ON_DELIVERY";
  status: "PENDING" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  deliveryFeeMinor?: number;
  lines: DashboardLine[];
  /** A Pending, unpaid card order whose payment deadline passed an hour ago. */
  overdue?: boolean;
};

/** Inserts one order and its lines, meeting every CHECK on `orders`; returns its order number. */
export async function insertDashboardOrder(order: DashboardOrder): Promise<string> {
  const subtotal = order.lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);
  const fee = order.deliveryFeeMinor ?? 0;
  const orderNumber = generateOrderNumber(randomInt);
  const paid = order.paidOn !== undefined;
  const cancelledPaidCard = paid && order.status === "CANCELLED" && order.method === "CARD";
  const [row] = await sql<{ id: string }>(
    `insert into orders (id, order_number, checkout_key, user_id, status, payment_method, currency,
       subtotal_minor, delivery_fee_minor, total_minor, recipient_name, recipient_phone, recipient_is_buyer,
       address_street, address_area, address_city, delivery_date, placed_on_store_date, placed_at, updated_at,
       stock_held, locale, payment_status, paid_at, payment_deadline, refund_state)
     values (gen_random_uuid()::text, $1, gen_random_uuid()::text, $2, $3::order_status, $4::payment_method, $5,
       $6::int, $7::int, $6::int + $7::int, 'Test Recipient', '+966500000000', false,
       '1 Test Street', 'Test Area', 'Test City', $8::date + 1, $8::date, ${NOON("8")}, now(),
       false, 'en', $9::payment_status, case when $10::date is null then null else ${NOON("10")} end,
       case when $11 then now() - interval '1 hour' end, $12::refund_state)
     returning id`,
    [
      orderNumber,
      order.userId,
      order.status,
      order.method,
      CURRENCY,
      subtotal,
      fee,
      order.placedOn,
      paid ? "PAID" : "UNPAID",
      order.paidOn ?? null,
      order.overdue === true,
      cancelledPaidCard ? "NEEDED" : "NONE",
    ],
  );
  for (const [index, line] of order.lines.entries()) {
    await sql(
      `insert into order_items (id, order_id, product_id, name_en, name_ar, unit_price_minor, quantity, position)
       values (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7)`,
      [row.id, line.productId, line.nameEn, line.nameAr, line.unitPriceMinor, line.quantity, index + 1],
    );
  }
  return orderNumber;
}

/** Inserts a verified account created at 12:00 store time on `createdOn`; returns its id. */
export async function insertDashboardUser({ createdOn, isAdmin = false }: { createdOn: IsoDate; isAdmin?: boolean }) {
  const email = `dash-${Date.now()}-${randomBytes(4).toString("hex")}@example.com`;
  const [row] = await sql<{ id: string }>(
    `insert into users (id, name, email, email_verified, locale, created_at, updated_at, is_admin)
     values (gen_random_uuid()::text, 'Dashboard Test', $1, true, 'en', ${NOON("2")}, now(), $3)
     returning id`,
    [email, createdOn, isAdmin],
  );
  return row.id;
}

/** A product's id and current names, read by slug (the seeded catalog; nothing is changed). */
export async function productBySlug(slug: string): Promise<{ id: string; nameEn: string; nameAr: string }> {
  const [row] = await sql<{ id: string; name_en: string; name_ar: string }>(
    "select id, name_en, name_ar from products where slug = $1",
    [slug],
  );
  if (!row) throw new Error(`No product ${slug}`);
  return { id: row.id, nameEn: row.name_en, nameAr: row.name_ar };
}

/** Removes the inserted orders (their lines and status changes cascade), then the accounts. */
export async function cleanUpDashboardData(orderNumbers: readonly string[], userIds: readonly string[]): Promise<void> {
  if (orderNumbers.length > 0) await sql("delete from orders where order_number = any($1)", [orderNumbers]);
  if (userIds.length > 0) await sql("delete from users where id = any($1)", [userIds]);
}
