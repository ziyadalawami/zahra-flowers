import {
  continueToReview,
  createOrdersFor,
  customerWithCart,
  fillCheckoutDetails,
  findOrders,
  sameCustomerWindow,
  submitPlaceOrder,
} from "./helpers/checkout";
import { expect, sql, test } from "./helpers/users";

// specs/007-checkout FR-020a, SC-005a: at most 5 open orders (specs/013: Pending, Preparing and Out
// for delivery) and 10 orders per store day.

// Each test signs up, verifies, logs in and fills a cart before checking out.
test.describe.configure({ timeout: 90_000 });

test("five pending orders show the pending-limit notice instead of the form", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await createOrdersFor(account.email, { pending: 5 });
  await page.goto("/en/checkout");
  const notice = page.locator('[data-slot="order-limit-notice"]');
  await expect(notice).toContainText("You already have 5 orders waiting for delivery");
  await expect(notice.getByRole("link", { name: "See my orders" })).toHaveAttribute("href", "/en/orders");
  await expect(notice.getByRole("link", { name: "Contact us" })).toHaveAttribute("href", "/en/contact");
  await expect(page.locator('[data-slot="checkout-details"]')).toHaveCount(0);
});

test("the limit counts every open order: Pending, Preparing and Out for delivery (specs/013 FR-022)", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  const numbers = await createOrdersFor(account.email, { pending: 5 });
  await sql("update orders set status = 'PREPARING' where order_number = any($1)", [numbers.slice(0, 2)]);
  await sql("update orders set status = 'OUT_FOR_DELIVERY' where order_number = any($1)", [numbers.slice(2, 4)]);
  await page.goto("/en/checkout");
  await expect(page.locator('[data-slot="order-limit-notice"]')).toContainText("You already have 5 orders waiting for delivery");

  // Delivering one frees a place.
  await sql("update orders set status = 'DELIVERED' where order_number = $1", [numbers[0]]);
  await page.goto("/en/checkout");
  await expect(page.locator('[data-slot="order-limit-notice"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="checkout-details"]')).toBeVisible();
});

test("ten orders today show the daily-limit notice even when few are pending", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  const numbers = await createOrdersFor(account.email, { placedToday: 10 });
  await sql("update orders set status = 'DELIVERED' where order_number = any($1)", [numbers.slice(0, 6)]);
  await page.goto("/en/checkout");
  await expect(page.locator('[data-slot="order-limit-notice"]')).toContainText("You have placed 10 orders today");
});

test("two pages placing at the same moment with four pending end on the same order", async ({ page, browser }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await createOrdersFor(account.email, { pending: 4 });
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  const second = await sameCustomerWindow(page, browser, "/en/checkout/review");

  await Promise.all([submitPlaceOrder(page), submitPlaceOrder(second)]);
  await expect(page).toHaveURL(/\/orders\//);
  await expect(second).toHaveURL(/\/orders\//);
  expect(new URL(page.url()).pathname).toBe(new URL(second.url()).pathname);
  const orders = await findOrders(account.email);
  expect(orders.filter((order) => order.status === "PENDING")).toHaveLength(5);
});
