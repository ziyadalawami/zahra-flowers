import type { Browser, Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import {
  continueToReview,
  createOrdersFor,
  currentWindow,
  customerWithCart,
  field,
  fillCheckoutDetails,
  findOrders,
  placeOrder,
  submitPlaceOrder,
  waitForHydration,
} from "./helpers/checkout";
import { clearDeliveryDate, countSlotBookings, farDate, resetDeliverySettings, setSlot } from "./helpers/delivery";
import { expect, randomIp, sql, test } from "./helpers/users";

// specs/012-delivery-slots-fee US2: a slot never takes more orders than its capacity (FR-004,
// FR-006–FR-008, FR-022, SC-001). Serial `catalog-mutating` project: it lowers capacities.

test.describe.configure({ timeout: 150_000 });

test.afterEach(async () => {
  await resetDeliverySettings({ capacity: 999 });
});

const slotOption = (page: Page, value: string) =>
  page.locator(`[data-slot="delivery-slot-option"]:has(input[value="${value}"])`);

/** A logged-in customer with a cart, in their own window. */
async function customerWindow(browser: Browser, baseURL: string | undefined, locale: "en" | "ar" = "en") {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  const account = await customerWithCart(page, [["sunset-tulips", 1]], locale);
  return { page, account };
}

async function stockOf(slug: string): Promise<number> {
  const [row] = await sql<{ stock: number }>("select stock from products where slug = $1", [slug]);
  return row.stock;
}

test("a full slot can't be chosen, and cancelling an order frees it", async ({ page, browser, baseURL }) => {
  const date = farDate(55, currentWindow().today);
  await clearDeliveryDate(date);
  await setSlot("MORNING", { capacity: 1 });

  await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page, { deliveryDate: date, deliverySlot: "morning" });
  await continueToReview(page);
  const orderNumber = await placeOrder(page);
  expect(await countSlotBookings(date, "MORNING")).toBe(1);

  const second = await customerWindow(browser, baseURL);
  await second.page.goto("/en/checkout");
  await fillCheckoutDetails(second.page, { deliveryDate: date, deliverySlot: "afternoon" });
  await expect(slotOption(second.page, "morning")).toContainText("Fully booked");
  await expect(second.page.locator('input[name="deliverySlot"][value="morning"]')).toBeDisabled();

  // An admin cancels the first order: Morning opens again.
  const admin = await (await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } })).newPage();
  await signUpAdminAndLogIn(admin, "Admin Capacity");
  await admin.goto(`/en/admin/orders/${orderNumber}`);
  const form = admin.locator('[data-slot="order-status-form"]');
  await form.getByRole("radio", { name: "Cancelled" }).check();
  await form.getByRole("button", { name: "Change status" }).click();
  await admin.locator('[data-slot="order-status-confirm"]').getByRole("button", { name: "Yes, change it" }).click();
  await expect.poll(() => countSlotBookings(date, "MORNING")).toBe(0);

  await second.page.reload();
  await waitForHydration(second.page);
  await fillCheckoutDetails(second.page, { deliveryDate: date, deliverySlot: "morning" });
  await expect(second.page.locator('input[name="deliverySlot"][value="morning"]')).toBeChecked();

  // Restoring the cancelled order into the now-full slot warns but is allowed (FR-022).
  await continueToReview(second.page);
  await placeOrder(second.page);
  await admin.reload();
  await form.getByRole("radio", { name: "Pending" }).check();
  await form.getByRole("button", { name: "Change status" }).click();
  await expect(admin.locator('[data-slot="order-status-over-capacity"]')).toContainText("1 of 1");
  await expectNoSeriousA11yIssues(admin);
  await admin.locator('[data-slot="order-status-confirm"]').getByRole("button", { name: "Yes, change it" }).click();
  await expect.poll(() => countSlotBookings(date, "MORNING")).toBe(2);
  await admin.context().close();
  await second.page.context().close();
});

test("a fully booked day is marked in the calendar and refused by the server", async ({ page, browser, baseURL }) => {
  const date = farDate(56, currentWindow().today);
  await clearDeliveryDate(date);
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  // Every slot at capacity 0: nothing is bookable anywhere, so a notice replaces the form.
  for (const key of ["MORNING", "AFTERNOON", "EVENING"] as const) await setSlot(key, { capacity: 0 });
  await page.goto("/en/checkout");
  await waitForHydration(page);
  await expect(page.locator('[data-slot="delivery-unavailable"]')).toBeVisible();
  await expectNoSeriousA11yIssues(page);

  // One slot full on one date only: Morning and Afternoon off, Evening capacity 1 with one order.
  await resetDeliverySettings({ capacity: 999 });
  await setSlot("MORNING", { enabled: false });
  await setSlot("AFTERNOON", { enabled: false });
  await setSlot("EVENING", { capacity: 1 });
  const [number] = await createOrdersFor(account.email, { pending: 1 });
  await sql(
    `update orders set delivery_date = $2::date, delivery_slot = 'EVENING', slot_start_minute = 960, slot_end_minute = 1200
      where order_number = $1`,
    [number, date],
  );
  await page.goto("/en/checkout");
  await waitForHydration(page);
  await page.locator('[data-slot="delivery-date-trigger"]').click();
  const calendar = page.locator('[data-slot="calendar"]');
  for (let step = 0; step < 4 && !(await calendar.locator(`[data-day="${date}"]:not([data-outside])`).count()); step += 1) {
    await calendar.getByRole("button", { name: "Next month" }).click();
  }
  const day = calendar.locator(`[data-day="${date}"]:not([data-outside])`);
  await expect(day).toHaveAttribute("data-disabled", "true");
  await expect(day.locator("button")).toHaveAccessibleName(/fully booked/);
  await page.keyboard.press("Escape");

  // Without JavaScript the date can be typed; the server refuses it.
  const context = await browser.newContext({ baseURL, storageState: await page.context().storageState(), javaScriptEnabled: false });
  const noJs = await context.newPage();
  await noJs.goto("/en/checkout");
  await fillCheckoutDetails(noJs, { deliveryDate: date, deliverySlot: "evening" });
  await noJs.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(noJs.locator('[data-slot="checkout-details"]')).toContainText("Every delivery time on this date is fully booked.");
  await context.close();
});

test("two customers racing for a slot's last place: exactly one order", async ({ browser, baseURL }) => {
  const date = farDate(57, currentWindow().today);
  await clearDeliveryDate(date);
  await setSlot("AFTERNOON", { capacity: 1 });
  const first = await customerWindow(browser, baseURL);
  const second = await customerWindow(browser, baseURL);
  for (const { page } of [first, second]) {
    await page.goto("/en/checkout");
    await fillCheckoutDetails(page, { deliveryDate: date, deliverySlot: "afternoon" });
    await continueToReview(page);
  }
  const stockBefore = await stockOf("sunset-tulips");

  await Promise.all([submitPlaceOrder(first.page), submitPlaceOrder(second.page)]);
  await expect.poll(async () => (await findOrders(first.account.email)).length + (await findOrders(second.account.email)).length).toBe(1);
  expect(await countSlotBookings(date, "AFTERNOON")).toBe(1);
  // Only the winner's unit left stock.
  expect(await stockOf("sunset-tulips")).toBe(stockBefore - 1);

  const loser = (await findOrders(first.account.email)).length === 0 ? first : second;
  await expect(loser.page).toHaveURL(/\/en\/checkout\?notice=slotFull$/);
  await expect(loser.page.locator('[data-slot="slot-notice"]')).toContainText("just filled up");
  await expect(loser.page.locator('input[name="deliverySlot"]:checked')).toHaveCount(0);
  await expect(field(loser.page, "recipientName")).not.toHaveValue("");
  await expectNoSeriousA11yIssues(loser.page);

  await loser.page.goto("/ar/checkout?notice=slotFull");
  await expect(loser.page.locator('[data-slot="slot-notice"]')).toBeVisible();
  await expectNoSeriousA11yIssues(loser.page);
  await first.page.context().close();
  await second.page.context().close();
});

test("lowering a capacity below existing bookings keeps the orders and shows the slot full", async ({
  page,
  browser,
  baseURL,
}) => {
  const date = farDate(58, currentWindow().today);
  await clearDeliveryDate(date);
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page, { deliveryDate: date, deliverySlot: "evening" });
  await continueToReview(page);
  await placeOrder(page);
  await setSlot("EVENING", { capacity: 0 });
  expect(await findOrders(account.email)).toHaveLength(1);

  const other = await customerWindow(browser, baseURL);
  await other.page.goto("/en/checkout");
  await fillCheckoutDetails(other.page, { deliveryDate: date, deliverySlot: "morning" });
  await expect(slotOption(other.page, "evening")).toContainText("Fully booked");
  await other.page.context().close();
});
