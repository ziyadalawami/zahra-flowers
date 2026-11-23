import { randomInt } from "node:crypto";
import { addDays } from "../../../src/lib/checkout/delivery-date";
import { generateOrderNumber } from "../../../src/lib/checkout/order-rules";
import { currentWindow } from "./checkout";
import { sql } from "./users";

// specs/019-admin-customers-formatting tasks T008: orders arranged directly (parameterized SQL
// only, modelled on `insertCouponOrder`), so the customer list figures can be tested without
// placing and paying every order through the store.

export type OrderInsert = {
  status?: "PENDING" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  paymentMethod?: "CASH_ON_DELIVERY" | "CARD";
  paymentStatus?: "UNPAID" | "PAID" | "FAILED";
  /** Card orders only (CHECK `orders_refund_needs_payment`). */
  refundState?: "NONE" | "NEEDED" | "REFUNDED";
  totalMinor?: number;
  /** When the order was placed; defaults to now. */
  placedAt?: Date;
};

export async function userIdOf(email: string): Promise<string> {
  const [user] = await sql<{ id: string }>("select id from users where email = $1", [email.toLowerCase()]);
  if (!user) throw new Error(`No user ${email}`);
  return user.id;
}

/** Inserts an order for the customer and returns its number. */
export async function insertOrder(email: string, options: OrderInsert = {}): Promise<string> {
  const userId = await userIdOf(email);
  const today = currentWindow().today;
  const orderNumber = generateOrderNumber(randomInt);
  const total = options.totalMinor ?? 5000;
  const card = options.paymentMethod === "CARD";
  const placedAt = options.placedAt ?? new Date();
  await sql(
    `insert into orders (id, order_number, checkout_key, user_id, status, payment_method, payment_status, refund_state,
       payment_deadline, paid_at, refunded_at, currency, total_minor, subtotal_minor, discount_minor,
       recipient_name, recipient_phone, recipient_is_buyer, address_street, address_area, address_city,
       delivery_date, placed_on_store_date, placed_at, updated_at)
     values (gen_random_uuid()::text, $1, gen_random_uuid()::text, $2, $3::order_status, $4::payment_method,
       $5::payment_status, $6::refund_state, $7::timestamptz,
       case when $5::text = 'PAID' then now() end, case when $6::text = 'REFUNDED' then now() end, $8, $9, $9, 0,
       'Test Recipient', '+966500000000', false, '1 Test Street', 'Test Area', 'Test City',
       $10::date, $11::date, $12::timestamptz, now())`,
    [
      orderNumber,
      userId,
      options.status ?? "PENDING",
      options.paymentMethod ?? "CASH_ON_DELIVERY",
      options.paymentStatus ?? "UNPAID",
      options.refundState ?? "NONE",
      // Only an unpaid card order has a live payment window.
      card && options.paymentStatus !== "PAID" ? new Date(Date.now() + 20 * 60_000).toISOString() : null,
      process.env.STORE_CURRENCY ?? "USD",
      total,
      addDays(today, 2),
      today,
      placedAt.toISOString(),
    ],
  );
  return orderNumber;
}

/** Sets when an account was created, to control "newest" order and ties. */
export async function setCreatedAt(email: string, date: Date): Promise<void> {
  await sql("update users set created_at = $1 where email = $2", [date.toISOString(), email.toLowerCase()]);
}

export type CustomerInsert = {
  name: string;
  email: string;
  verified?: boolean;
  isAdmin?: boolean;
  locale?: "en" | "ar";
  createdAt?: Date;
};

/**
 * Inserts an account straight into `users` (no password, so it can't log in): enough for the
 * customer list, which only reads the row and its orders. Returns the id.
 */
export async function insertCustomer({ name, email, verified = true, isAdmin = false, locale = "en", createdAt = new Date() }: CustomerInsert): Promise<string> {
  const [row] = await sql<{ id: string }>(
    `insert into users (id, name, email, email_verified, is_admin, locale, created_at, updated_at)
     values (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6::timestamptz, now()) returning id`,
    [name, email.toLowerCase(), verified, isAdmin, locale, createdAt.toISOString()],
  );
  return row.id;
}

/** A moment `days` days ago (plus `minutes`), for ordering accounts and orders. */
export function daysAgo(days: number, minutes = 0): Date {
  return new Date(Date.now() - days * 86_400_000 - minutes * 60_000);
}
