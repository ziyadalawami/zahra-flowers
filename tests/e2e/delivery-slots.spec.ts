import type { Browser } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import {
  chooseSlot,
  comfortableDate,
  continueToReview,
  createOrdersFor,
  currentWindow,
  customerWithCart,
  field,
  fillCheckoutDetails,
  findOrders,
  placeOrder,
  setDeliveryDate,
  waitForHydration,
} from "./helpers/checkout";
import { clearDeliveryDate, farDate, resetDeliverySettings, setSlot } from "./helpers/delivery";
import { expect, randomIp, sql, test } from "./helpers/users";

// specs/012-delivery-slots-fee US1: customers choose a delivery time (FR-001–FR-010). Runs in the
// serial `catalog-mutating` project: it switches slots off and lowers capacity (research R13).

test.describe.configure({ timeout: 120_000 });

test.afterEach(async () => {
  await resetDeliverySettings({ capacity: 999 });
});

const slotGroup = '[data-slot="delivery-slot-field"]';
const option = (value: string) => `[data-slot="delivery-slot-option"]:has(input[value="${value}"])`;

async function adminPage(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  await signUpAdminAndLogIn(page, "Admin Slots");
  return page;
}

test("the three slots render in order with their times, in English and Arabic", async ({ page }) => {
  await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await waitForHydration(page);
  const options = page.locator(`${slotGroup} [data-slot="delivery-slot-option"]`);
  await expect(options).toHaveCount(3);
  await expect(options.nth(0)).toContainText("Morning");
  await expect(options.nth(0)).toContainText("9:00");
  await expect(options.nth(1)).toContainText("Afternoon");
  await expect(options.nth(2)).toContainText("Evening");
  await expect(options.nth(2)).toContainText("8:00");
  await expectNoSeriousA11yIssues(page);

  await page.goto("/ar/checkout");
  await waitForHydration(page);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(options.nth(0)).toContainText("الصباح");
  const text = await page.locator(slotGroup).innerText();
  expect(text).not.toMatch(/[٠-٩]/);
  expect(text).toMatch(/\d/);
  await expectNoSeriousA11yIssues(page);
});

test("a missing or forged slot is refused and everything else is kept", async ({ page }) => {
  await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  const details = await fillCheckoutDetails(page, { deliveryDate: comfortableDate() });
  // Un-check the slot: nothing chosen.
  await page.evaluate(() => {
    for (const input of document.querySelectorAll<HTMLInputElement>('input[name="deliverySlot"]')) input.checked = false;
  });
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page.locator(slotGroup)).toContainText("This field is required.");
  await expect(page.locator(slotGroup)).toBeFocused();
  await expect(field(page, "recipientName")).toHaveValue(details.recipientName);

  // A value that isn't a slot.
  await chooseSlot(page, "morning");
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('input[name="deliverySlot"]:checked');
    if (input) input.value = "night";
  });
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page.locator(slotGroup)).toContainText("This field is required.");
  await expect(page).toHaveURL(/\/en\/checkout$/);
});

test("the chosen slot reaches the review, the order page, My orders and the admin panel", async ({
  page,
  browser,
  baseURL,
}) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page, { deliverySlot: "afternoon" });
  await continueToReview(page);
  const summary = page.locator('[data-slot="order-summary"]');
  await expect(summary).toContainText("Afternoon");

  // "Edit details" keeps the slot.
  await page.goto("/en/checkout");
  await expect(page.locator('input[name="deliverySlot"][value="afternoon"]')).toBeChecked();
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/checkout\/review$/);

  const orderNumber = await placeOrder(page);
  await expect(page.locator('[data-slot="order-delivery-date"]')).toContainText("Afternoon");
  const [order] = await findOrders(account.email);
  expect(order.delivery_slot).toBe("AFTERNOON");
  expect(order.slot_start_minute).toBe(720);
  expect(order.slot_end_minute).toBe(960);

  await page.goto("/en/orders");
  await expect(page.locator('[data-slot="order-card"]').first()).toContainText("Afternoon");

  const admin = await adminPage(browser, baseURL);
  await admin.goto(`/en/admin/orders/${orderNumber}`);
  await expect(admin.locator('[data-slot="order-delivery-date"]')).toContainText("Afternoon");
  await admin.context().close();
});

test("a switched-off slot is shown as not available, and a date change unchecks a slot it can't take", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await setSlot("EVENING", { enabled: false });
  // Make Morning full on one far date: capacity 1 and one order there.
  const full = farDate(50, currentWindow().today);
  await clearDeliveryDate(full);
  await setSlot("MORNING", { capacity: 1 });
  const [number] = await createOrdersFor(account.email, { pending: 1 });
  await sql(
    `update orders set delivery_date = $2::date, delivery_slot = 'MORNING', slot_start_minute = 540, slot_end_minute = 720
      where order_number = $1`,
    [number, full],
  );

  await page.goto("/en/checkout");
  await waitForHydration(page);
  await expect(page.locator(option("evening"))).toContainText("Not available");
  await expect(page.locator('input[name="deliverySlot"][value="evening"]')).toBeDisabled();

  await setDeliveryDate(page, comfortableDate());
  await chooseSlot(page, "morning");
  await setDeliveryDate(page, full);
  await expect(page.locator(option("morning"))).toContainText("Fully booked");
  await expect(page.locator('input[name="deliverySlot"][value="morning"]')).not.toBeChecked();
  await expect(page.locator(slotGroup)).toContainText("isn't available on this date");
});

test("without JavaScript the radios work and a slot switched off meanwhile is refused", async ({ browser, baseURL }) => {
  const arrange = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const setup = await arrange.newPage();
  const account = await customerWithCart(setup, [["sunset-tulips", 1]]);
  const state = await arrange.storageState();
  await arrange.close();

  const context = await browser.newContext({ baseURL, storageState: state, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page, { deliverySlot: "morning" });
  await setSlot("MORNING", { enabled: false });
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page.locator(slotGroup)).toContainText("This time isn't offered.");

  await page.locator('input[name="deliverySlot"][value="evening"]').check();
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/checkout\/review$/);
  await expect(page.locator("main")).toContainText("Evening");
  expect(await findOrders(account.email)).toHaveLength(0);
  await context.close();
});

test("a draft without a slot goes back to the details form", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  await sql(
    "update checkout_drafts set delivery_slot = null where user_id = (select id from users where email = $1)",
    [account.email.toLowerCase()],
  );
  await page.goto("/en/checkout/review");
  await expect(page).toHaveURL(/\/en\/checkout$/);
  await expect(page.locator('input[name="deliverySlot"]:checked')).toHaveCount(0);
});
