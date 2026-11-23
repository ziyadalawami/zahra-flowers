import type { Browser, Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { continueToReview, customerWithCart, fillCheckoutDetails, placeOrder, submitPlaceOrder, waitForHydration } from "./helpers/checkout";
import { applyCode, couponError, couponOrders, createCoupon, discountRow, insertCouponOrder, updateCoupon } from "./helpers/coupons";
import { cancelAsCustomer, orderStatus } from "./helpers/orders";
import { chooseCard, makeOverdue, runExpiry } from "./helpers/payments";
import { expect, randomIp, test } from "./helpers/users";

// specs/018-discount-coupons US4 (FR-006, FR-012, FR-013, FR-015, SC-002, research R2, R3, R6,
// R12): the last use goes to one customer, cancellations give uses back, restores warn, and a
// coupon changed before "Place order" is never charged unseen.

test.describe.configure({ timeout: 180_000 });

const SLUG = "sunset-tulips";

/** A customer in a separate browser context, on the review page with the code applied. */
async function customerOnReview(browser: Browser, baseURL: string | undefined, code: string): Promise<{ page: Page; email: string }> {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  const account = await customerWithCart(page, [[SLUG, 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  await waitForHydration(page);
  await applyCode(page, code);
  await expect(discountRow(page)).toContainText(code);
  return { page, email: account.email };
}

test("two customers place at once with the last use: exactly one order gets the coupon", async ({ browser, baseURL }) => {
  const coupon = await createCoupon({ usageLimit: 1, perCustomerLimit: 1 });
  const first = await customerOnReview(browser, baseURL, coupon.code);
  const second = await customerOnReview(browser, baseURL, coupon.code);

  await Promise.all([submitPlaceOrder(first.page), submitPlaceOrder(second.page)]);
  const placed = /\/orders\/[0-9A-Z]{8}\?placed=1$/;
  await expect
    .poll(async () => [first.page.url(), second.page.url()].filter((url) => placed.test(url)).length, { timeout: 30_000 })
    .toBe(1);
  const loser = placed.test(first.page.url()) ? second.page : first.page;
  await expect(loser.locator('[data-slot="coupon-changed"]')).toContainText("just been used up");
  await expect(loser.locator('[data-slot="coupon-no-longer-applies"]')).toBeVisible();
  expect(await couponOrders(coupon.code)).toHaveLength(1);

  await first.page.context().close();
  await second.page.context().close();
});

test("a customer cancellation gives the use back", async ({ browser, baseURL }) => {
  const coupon = await createCoupon({ usageLimit: 1 });
  const first = await customerOnReview(browser, baseURL, coupon.code);
  const orderNumber = await placeOrder(first.page);
  await cancelAsCustomer(first.page, orderNumber);
  expect(await orderStatus(orderNumber)).toBe("CANCELLED");

  const second = await customerOnReview(browser, baseURL, coupon.code);
  await placeOrder(second.page);
  expect((await couponOrders(coupon.code)).map((order) => order.status)).toEqual(["CANCELLED", "PENDING"]);
  await first.page.context().close();
  await second.page.context().close();
});

test("an unpaid card order gives the use back once overdue, swept or not", async ({ browser, baseURL, request }) => {
  // Not swept: an overdue unpaid card order of another customer doesn't block the last use.
  const unswept = await createCoupon({ usageLimit: 1 });
  const holder = await customerOnReview(browser, baseURL, unswept.code);
  await insertCouponOrder(holder.email, unswept, { card: { deadlinePassed: true } });
  const other = await customerOnReview(browser, baseURL, unswept.code);
  await placeOrder(other.page);
  expect(await couponOrders(unswept.code)).toHaveLength(2);

  // Swept by the daily expiry route: the order is cancelled and the use is free again.
  const swept = await createCoupon({ usageLimit: 1 });
  const payer = await customerOnReview(browser, baseURL, swept.code);
  await chooseCard(payer.page);
  await payer.page.locator('[data-slot="place-order"] button[type="submit"]').click();
  await expect(payer.page).toHaveURL(/\/payments\/test-gateway\//);
  const [cardOrder] = await couponOrders(swept.code);
  await makeOverdue(cardOrder.order_number);
  expect(await runExpiry(request)).toBe(200);
  expect(await orderStatus(cardOrder.order_number)).toBe("CANCELLED");
  const next = await customerOnReview(browser, baseURL, swept.code);
  await placeOrder(next.page);

  for (const page of [holder.page, other.page, payer.page, next.page]) await page.context().close();
});

test("restoring a cancelled order over the limit warns staff, and the list shows it", async ({ page, browser, baseURL }) => {
  const coupon = await createCoupon({ usageLimit: 1 });
  const first = await customerOnReview(browser, baseURL, coupon.code);
  const cancelled = await placeOrder(first.page);
  await cancelAsCustomer(first.page, cancelled);
  const second = await customerOnReview(browser, baseURL, coupon.code);
  await placeOrder(second.page);

  await signUpAdminAndLogIn(page);
  await page.goto(`/en/admin/orders/${cancelled}`);
  await waitForHydration(page);
  await page.locator('[data-slot="order-status-form"]').getByRole("radio", { name: "Pending", exact: true }).check();
  await page.getByRole("button", { name: "Change status" }).click();
  await expect(page.locator('[data-slot="order-status-coupon-restore"]')).toContainText(coupon.code);
  await expect(page.locator('[data-slot="order-status-coupon-restore"]')).toContainText("no uses left");
  await page.locator('[data-slot="order-status-confirm"]').getByRole("button", { name: "Yes, change it" }).click();
  await expect.poll(() => orderStatus(cancelled)).toBe("PENDING");

  await page.goto(`/en/admin/coupons?q=${coupon.code}`);
  await expect(page.locator('[data-slot="coupon-uses"]').first()).toContainText("2 of 1");
  await expect(page.locator('[data-slot="coupon-status"]').first()).toHaveText("Used up");
  await first.page.context().close();
  await second.page.context().close();
});

test("a coupon disabled or changed after review refuses the order until it is reviewed again", async ({ browser, baseURL }) => {
  const disabled = await createCoupon({ percent: 10 });
  const one = await customerOnReview(browser, baseURL, disabled.code);
  await updateCoupon(disabled.id, { enabled: false });
  await submitPlaceOrder(one.page);
  await expect(one.page.locator('[data-slot="coupon-changed"]')).toContainText("no longer valid");
  expect(await couponOrders(disabled.code)).toHaveLength(0);
  await expect(discountRow(one.page)).toHaveCount(0);

  const changed = await createCoupon({ percent: 10 });
  const two = await customerOnReview(browser, baseURL, changed.code);
  await updateCoupon(changed.id, { percent: 25 });
  await submitPlaceOrder(two.page);
  await expect(two.page.locator('[data-slot="coupon-changed"]')).toContainText("discount was updated");
  expect(await couponOrders(changed.code)).toHaveLength(0);
  // The refreshed summary shows the new discount; placing again now succeeds.
  await placeOrder(two.page);
  expect(await couponOrders(changed.code)).toHaveLength(1);
  await expect(couponError(two.page)).toHaveCount(0);

  await one.page.context().close();
  await two.page.context().close();
});
