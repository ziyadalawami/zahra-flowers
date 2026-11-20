import { randomInt } from "node:crypto";
import { expect, type Browser, type Page } from "@playwright/test";
import { addDays, deliveryWindow, type IsoDate } from "../../../src/lib/checkout/delivery-date";
import { generateOrderNumber } from "../../../src/lib/checkout/order-rules";
import { addFromProductPage } from "./cart";
import { DEFAULT_SLOTS } from "./delivery-defaults";
import { logIn, signUpAndVerify, sql } from "./users";

// specs/007-checkout tasks T018: filling the checkout form, expected dates, and arranging orders.

const STORE_TIME_ZONE = process.env.STORE_TIME_ZONE ?? "Asia/Riyadh";

/**
 * The allowed delivery dates right now, computed exactly like the server does (research R2), with
 * the default slots the global setup restores (specs/012-delivery-slots-fee research R13).
 */
export function currentWindow() {
  return deliveryWindow(new Date(), STORE_TIME_ZONE, DEFAULT_SLOTS);
}

export function expectedEarliestDate(): IsoDate {
  return currentWindow().earliest;
}

/** A safe date to pick: a few days after the earliest, so it never crosses the cut-off mid-test. */
export function comfortableDate(): IsoDate {
  return addDays(expectedEarliestDate(), 3);
}

export type CheckoutDetailsInput = {
  recipientName: string;
  recipientPhone: string;
  addressStreet: string;
  addressArea: string;
  addressCity: string;
  addressNotes: string;
  deliveryDate: IsoDate;
  /** specs/012-delivery-slots-fee: the slot radio's value. */
  deliverySlot: "morning" | "afternoon" | "evening";
  giftMessage: string;
};

export const DEFAULT_DETAILS: CheckoutDetailsInput = {
  recipientName: "Layla Haddad",
  recipientPhone: "+966 50 123 4567",
  addressStreet: "12 Garden Street, Building 4",
  addressArea: "Al Olaya",
  addressCity: "Riyadh",
  addressNotes: "Blue door next to the bakery",
  deliveryDate: comfortableDate(),
  deliverySlot: "afternoon",
  giftMessage: "",
};

/** Field by its form name (labels differ per language). */
export function field(page: Page, name: keyof CheckoutDetailsInput) {
  return page.locator(`[name="${name}"]:not([type="hidden"])`);
}

/**
 * Sets the delivery date: through the native input when it is shown (no JavaScript), otherwise
 * through the calendar picker.
 */
export async function setDeliveryDate(page: Page, date: IsoDate): Promise<void> {
  const native = page.locator('input[type="date"][name="deliveryDate"]');
  if (await native.count()) {
    await native.fill(date);
    return;
  }
  await page.locator('[data-slot="delivery-date-trigger"]').click();
  const calendar = page.locator('[data-slot="calendar"]');
  await expect(calendar).toBeVisible();
  const day = calendar.locator(`[data-day="${date}"]:not([data-outside]) button`);
  for (let step = 0; step < 4 && !(await day.count()); step += 1) {
    await calendar.getByRole("button", { name: /^(Next month|الشهر التالي)$/ }).click();
  }
  await day.click();
  await expect(calendar).toBeHidden();
}

/** Waits until client components are interactive (the cart provider's toast region only exists then). */
export async function waitForHydration(page: Page): Promise<void> {
  // Next's inline bootstrap scripts only run when the page has JavaScript enabled.
  const javaScriptOn = await page.evaluate(() => "__next_f" in self).catch(() => false);
  if (!javaScriptOn) return;
  await expect(page.locator('[data-slot="cart-toasts"]')).toBeAttached();
  await page.waitForFunction(() => document.readyState === "complete");
}

export async function fillCheckoutDetails(page: Page, overrides: Partial<CheckoutDetailsInput> = {}): Promise<CheckoutDetailsInput> {
  const details = { ...DEFAULT_DETAILS, ...overrides };
  await waitForHydration(page);
  await field(page, "recipientName").fill(details.recipientName);
  await field(page, "recipientPhone").fill(details.recipientPhone);
  await field(page, "addressStreet").fill(details.addressStreet);
  await field(page, "addressArea").fill(details.addressArea);
  await field(page, "addressCity").fill(details.addressCity);
  await field(page, "addressNotes").fill(details.addressNotes);
  await setDeliveryDate(page, details.deliveryDate);
  await chooseSlot(page, details.deliverySlot);
  await field(page, "giftMessage").fill(details.giftMessage);
  return details;
}

/** Checks a delivery slot radio (specs/012-delivery-slots-fee). */
export async function chooseSlot(page: Page, slot: CheckoutDetailsInput["deliverySlot"]): Promise<void> {
  await page.locator(`input[name="deliverySlot"][value="${slot}"]`).check();
}

/** Presses "Continue to summary" and waits for the review page. */
export async function continueToReview(page: Page, locale: "en" | "ar" = "en"): Promise<void> {
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/checkout/review$`));
}

/** Ticks the cash-on-delivery box and places the order; returns the order number from the URL. */
export async function placeOrder(page: Page): Promise<string> {
  await page.locator('input[name="codConfirmed"]').check();
  await page.locator('[data-slot="place-order"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/orders\/[0-9A-Z]{8}\?placed=1$/);
  return new URL(page.url()).pathname.split("/").pop() ?? "";
}

/**
 * Ticks the box and submits the place-order form from inside the page, `times` times in the same
 * moment. The page is brought to the front first: Chromium holds back work in background tabs.
 */
export async function submitPlaceOrder(page: Page, times = 1): Promise<void> {
  await page.bringToFront();
  await waitForHydration(page);
  await page.evaluate((count) => {
    const form = document.querySelector<HTMLFormElement>('[data-slot="place-order"]');
    const box = form?.querySelector<HTMLInputElement>('input[name="codConfirmed"]');
    if (!form || !box) throw new Error("No place-order form");
    box.checked = true;
    for (let index = 0; index < count; index += 1) form.requestSubmit();
  }, times);
}

/**
 * A second window logged in as the same customer (same cookies), opened on `path`. Unlike a second
 * tab, it is never in the background, so both windows can act at the same moment.
 */
export async function sameCustomerWindow(page: Page, browser: Browser, path: string): Promise<Page> {
  const context = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    storageState: await page.context().storageState(),
    extraHTTPHeaders: { "X-Forwarded-For": "10.250.250.250" },
  });
  const second = await context.newPage();
  await second.goto(path);
  await waitForHydration(second);
  return second;
}

/** A verified, logged-in customer with the given products in their cart. */
export async function customerWithCart(
  page: Page,
  lines: readonly [string, number][],
  locale: "en" | "ar" = "en",
): Promise<{ email: string; name: string }> {
  const account = await signUpAndVerify(page, { locale });
  await logIn(page, { email: account.email });
  for (const [slug, quantity] of lines) {
    await addFromProductPage(page, slug, quantity);
  }
  return account;
}

// --- Database arranging and checks (parameterized SQL only) ---

export type OrderRow = {
  id: string;
  order_number: string;
  status: string;
  payment_method: string;
  total_minor: number;
  subtotal_minor: number;
  delivery_fee_minor: number;
  delivery_slot: string | null;
  slot_start_minute: number | null;
  slot_end_minute: number | null;
  recipient_name: string;
  address_city: string;
  gift_message: string | null;
  delivery_date: string;
};

export async function findOrders(email: string): Promise<OrderRow[]> {
  return sql<OrderRow>(
    `select o.id, o.order_number, o.status::text as status, o.payment_method::text as payment_method,
            o.total_minor, o.subtotal_minor, o.delivery_fee_minor, o.delivery_slot::text as delivery_slot,
            o.slot_start_minute, o.slot_end_minute, o.recipient_name, o.address_city, o.gift_message,
            to_char(o.delivery_date, 'YYYY-MM-DD') as delivery_date
       from orders o join users u on u.id = o.user_id
      where u.email = $1
      order by o.placed_at`,
    [email.toLowerCase()],
  );
}

/**
 * Inserts orders for this account: `pending` with status PENDING placed on earlier days, and
 * `placedToday` placed on today's store date (also PENDING unless changed afterwards).
 */
export async function createOrdersFor(email: string, { pending = 0, placedToday = 0 }: { pending?: number; placedToday?: number }): Promise<string[]> {
  const [user] = await sql<{ id: string }>("select id from users where email = $1", [email.toLowerCase()]);
  if (!user) throw new Error(`No user ${email}`);
  const today = currentWindow().today;
  const numbers: string[] = [];
  const total = pending + placedToday;
  for (let index = 0; index < total; index += 1) {
    const orderNumber = generateOrderNumber(randomInt);
    const placedOn = index < pending ? addDays(today, -1 - index) : today;
    await sql(
      `insert into orders (id, order_number, checkout_key, user_id, status, payment_method, currency, total_minor, subtotal_minor,
         recipient_name, recipient_phone, recipient_is_buyer, address_street, address_area, address_city,
         delivery_date, placed_on_store_date, placed_at, updated_at)
       values (gen_random_uuid()::text, $1, gen_random_uuid()::text, $2, 'PENDING', 'CASH_ON_DELIVERY', $3, 4500, 4500,
         'Test Recipient', '+966500000000', false, '1 Test Street', 'Test Area', 'Test City',
         $4::date, $5::date, now(), now())`,
      [orderNumber, user.id, process.env.STORE_CURRENCY ?? "USD", addDays(today, 2), placedOn],
    );
    numbers.push(orderNumber);
  }
  return numbers;
}
