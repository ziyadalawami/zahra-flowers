import { randomBytes, randomInt } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { addDays, type IsoDate } from "../../../src/lib/checkout/delivery-date";
import { generateOrderNumber } from "../../../src/lib/checkout/order-rules";
import { currentWindow } from "./checkout";
import { sql } from "./users";

// specs/018-discount-coupons tasks T012: arranging coupons directly (parameterized SQL only), so
// the checkout stories can be tested without the admin pages. Every call makes its own code, so
// specs never share a coupon.

export type CouponInsert = {
  code: string;
  kind: "PERCENTAGE" | "FIXED_AMOUNT";
  percent: number | null;
  amountMinor: number | null;
  maxDiscountMinor: number | null;
  minOrderMinor: number | null;
  expiresOn: IsoDate;
  usageLimit: number;
  perCustomerLimit: number;
  enabled: boolean;
};

export type CouponRow = CouponInsert & { id: string };

/** A fresh upper-case code such as `T7K2M9QX`. */
export function uniqueCode(prefix = "T"): string {
  return `${prefix}${randomBytes(5).toString("hex").toUpperCase()}`;
}

/** Inserts a coupon: by default 10% off, valid 30 days, 1000 uses, 1 per customer, enabled. */
export async function createCoupon(overrides: Partial<CouponInsert> = {}): Promise<CouponRow> {
  const kind = overrides.kind ?? "PERCENTAGE";
  const coupon: CouponInsert = {
    code: uniqueCode(),
    kind,
    percent: kind === "PERCENTAGE" ? 10 : null,
    amountMinor: kind === "FIXED_AMOUNT" ? 500 : null,
    maxDiscountMinor: null,
    minOrderMinor: null,
    expiresOn: addDays(currentWindow().today, 30),
    usageLimit: 1000,
    perCustomerLimit: 1,
    enabled: true,
    ...overrides,
  };
  const [row] = await sql<{ id: string }>(
    `insert into coupons (id, code, kind, percent, amount_minor, max_discount_minor, min_order_minor, expires_on,
       usage_limit, per_customer_limit, enabled, updated_at)
     values (replace(gen_random_uuid()::text, '-', ''), $1, $2::coupon_kind, $3, $4, $5, $6, $7::date, $8, $9, $10, now())
     returning id`,
    [
      coupon.code,
      coupon.kind,
      coupon.percent,
      coupon.amountMinor,
      coupon.maxDiscountMinor,
      coupon.minOrderMinor,
      coupon.expiresOn,
      coupon.usageLimit,
      coupon.perCustomerLimit,
      coupon.enabled,
    ],
  );
  return { ...coupon, id: row.id };
}

/** Changes a coupon directly (expire, disable, exhaust, edit its value) and bumps its version. */
export async function updateCoupon(
  id: string,
  patch: Partial<Pick<CouponInsert, "enabled" | "expiresOn" | "usageLimit" | "percent" | "amountMinor" | "minOrderMinor">>,
): Promise<void> {
  await sql(
    `update coupons
        set enabled = coalesce($2, enabled), expires_on = coalesce($3::date, expires_on),
            usage_limit = coalesce($4, usage_limit), percent = coalesce($5, percent),
            amount_minor = coalesce($6, amount_minor), min_order_minor = coalesce($7, min_order_minor),
            version = version + 1, updated_at = now()
      where id = $1`,
    [
      id,
      patch.enabled ?? null,
      patch.expiresOn ?? null,
      patch.usageLimit ?? null,
      patch.percent ?? null,
      patch.amountMinor ?? null,
      patch.minOrderMinor ?? null,
    ],
  );
}

export type CouponOrderRow = {
  order_number: string;
  status: string;
  user_email: string;
  discount_minor: number;
  subtotal_minor: number;
  delivery_fee_minor: number;
  total_minor: number;
};

/** Orders placed with this code, oldest first. */
export async function couponOrders(code: string): Promise<CouponOrderRow[]> {
  return sql<CouponOrderRow>(
    `select o.order_number, o.status::text as status, u.email as user_email, o.discount_minor, o.subtotal_minor,
            o.delivery_fee_minor, o.total_minor
       from orders o join users u on u.id = o.user_id
      where o.coupon_code = $1
      order by o.placed_at`,
    [code],
  );
}

/**
 * Inserts a Pending cash order that used `coupon` for the given customer (counts as one use), with
 * a 50.00 subtotal and the coupon's 10% (or fixed amount) as its discount. Returns the number.
 */
export async function insertCouponOrder(
  email: string,
  coupon: CouponRow,
  options: { status?: string; card?: { deadlinePassed: boolean } } = {},
): Promise<string> {
  const [user] = await sql<{ id: string }>("select id from users where email = $1", [email.toLowerCase()]);
  if (!user) throw new Error(`No user ${email}`);
  const today = currentWindow().today;
  const orderNumber = generateOrderNumber(randomInt);
  const subtotal = 5000;
  const discount =
    coupon.kind === "PERCENTAGE" ? Math.floor((subtotal * (coupon.percent ?? 0)) / 100) : Math.min(coupon.amountMinor ?? 0, subtotal);
  const card = options.card;
  await sql(
    `insert into orders (id, order_number, checkout_key, user_id, status, payment_method, payment_deadline, currency,
       total_minor, subtotal_minor, discount_minor, coupon_id, coupon_code, coupon_kind, coupon_percent, coupon_amount_minor,
       recipient_name, recipient_phone, recipient_is_buyer, address_street, address_area, address_city,
       delivery_date, placed_on_store_date, placed_at, updated_at)
     values (gen_random_uuid()::text, $1, gen_random_uuid()::text, $2, $3::order_status, $4::payment_method,
       $5::timestamptz, $6, $7, $8, $9, $10, $11, $12::coupon_kind, $13, $14,
       'Test Recipient', '+966500000000', false, '1 Test Street', 'Test Area', 'Test City',
       $15::date, $16::date, now(), now())`,
    [
      orderNumber,
      user.id,
      options.status ?? "PENDING",
      card ? "CARD" : "CASH_ON_DELIVERY",
      card ? new Date(Date.now() + (card.deadlinePassed ? -60_000 : 20 * 60_000)).toISOString() : null,
      process.env.STORE_CURRENCY ?? "USD",
      subtotal - discount,
      subtotal,
      discount,
      coupon.id,
      coupon.code,
      coupon.kind,
      coupon.percent,
      coupon.amountMinor,
      addDays(today, 2),
      today,
    ],
  );
  return orderNumber;
}

// --- Page helpers for the checkout summary (contracts/ui-coupons.md) ---

export function couponInput(page: Page) {
  return page.locator('[data-slot="coupon-form"] input[name="code"]');
}

/** Types a code and presses Apply; waits for the request to finish. */
export async function applyCode(page: Page, code: string): Promise<void> {
  await couponInput(page).fill(code);
  await page.locator('[data-slot="coupon-form"] button[name="intent"][value="apply"]').click();
  await expect(page.locator('[data-slot="coupon-form"] button[name="intent"][value="apply"]')).not.toHaveAttribute(
    "aria-busy",
    "true",
  );
}

export async function removeCode(page: Page): Promise<void> {
  await page.locator('[data-slot="coupon-form"] button[name="intent"][value="remove"]').click();
  await expect(page).toHaveURL(/coupon=removed/);
}

export function couponError(page: Page) {
  return page.locator('[data-slot="coupon-error"]');
}

/** The whole discount row: the "Discount (CODE)" label and the "−amount" value. */
export function discountRow(page: Page) {
  return page.locator('[data-slot="charges-discount-row"]');
}
