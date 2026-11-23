import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { formatPrice, priceOf } from "./helpers/cart";
import { continueToReview, customerWithCart, fillCheckoutDetails, placeOrder, waitForHydration } from "./helpers/checkout";
import { applyCode, couponInput, couponOrders, createCoupon, discountRow, removeCode } from "./helpers/coupons";
import { waitForEmail } from "./helpers/outbox";
import { chooseCard } from "./helpers/payments";
import { expect, test } from "./helpers/users";

// specs/018-discount-coupons US1 (FR-007–FR-011, FR-016, FR-017, SC-001, SC-002). Fresh accounts
// and their own codes; the delivery fee is 0 as reset by global setup.

test.describe.configure({ timeout: 120_000 });

const SLUG = "blush-rose-posy";
const SUBTOTAL = priceOf(SLUG) * 2;

async function onReview(page: Parameters<typeof customerWithCart>[0], locale: "en" | "ar" = "en") {
  const account = await customerWithCart(page, [[SLUG, 2]], locale);
  await page.goto(`/${locale}/checkout`);
  await fillCheckoutDetails(page);
  await continueToReview(page, locale);
  return account;
}

const total = (page: Parameters<typeof customerWithCart>[0]) => page.locator('[data-slot="checkout-total"]');

test("a percentage code typed loosely applies, survives editing the details, and is replaced and removed", async ({
  page,
}) => {
  const fifteen = await createCoupon({ percent: 15 });
  const fixed = await createCoupon({ kind: "FIXED_AMOUNT", amountMinor: 1000 });
  await onReview(page);
  await waitForHydration(page);

  // Spaces and lower case are forgiven (FR-008).
  await applyCode(page, `  ${fifteen.code.toLowerCase()} `);
  await expect(page).toHaveURL(/coupon=applied/);
  const discount = Math.floor((SUBTOTAL * 15) / 100);
  await expect(discountRow(page)).toContainText(fifteen.code);
  await expect(discountRow(page)).toContainText(formatPrice(discount));
  await expect(total(page)).toHaveText(formatPrice(SUBTOTAL - discount));
  await expect(page.locator('[data-slot="coupon-applied"]')).toContainText(fifteen.code);
  await expectNoSeriousA11yIssues(page);

  // Back to the details and forward again: the code is kept (research R5).
  await page.goto("/en/checkout");
  await continueToReview(page);
  await expect(discountRow(page)).toContainText(fifteen.code);

  // A new code replaces the current one (FR-011).
  await applyCode(page, fixed.code);
  await expect(page).toHaveURL(/coupon=replaced/);
  await expect(page.locator('[data-slot="coupon-notice"]')).toBeVisible();
  await expect(discountRow(page)).toHaveCount(1);
  await expect(discountRow(page)).toContainText(fixed.code);
  await expect(total(page)).toHaveText(formatPrice(SUBTOTAL - 1000));

  await removeCode(page);
  await expect(discountRow(page)).toHaveCount(0);
  await expect(total(page)).toHaveText(formatPrice(SUBTOTAL));
  await expect(couponInput(page)).toHaveValue("");
});

test("a cash order keeps the discount on its page, in My orders and in the email", async ({ page }) => {
  const coupon = await createCoupon({ percent: 20 });
  const account = await onReview(page);
  await applyCode(page, coupon.code);
  const discount = Math.floor((SUBTOTAL * 20) / 100);
  await expect(total(page)).toHaveText(formatPrice(SUBTOTAL - discount));

  const started = Date.now();
  const orderNumber = await placeOrder(page);
  await expect(page.locator('[data-slot="charges-discount"]')).toContainText(formatPrice(discount));
  await expect(page.locator('[data-slot="order-total"]')).toHaveText(formatPrice(SUBTOTAL - discount));

  await page.goto("/en/orders");
  await expect(page.locator('[data-slot="order-coupon-line"]').first()).toContainText(coupon.code);

  const email = await waitForEmail(account.email, "orderConfirmation", { after: started, orderNumber });
  expect(email.text).toContain(coupon.code);
  expect(email.text).toContain(formatPrice(discount));

  const [row] = await couponOrders(coupon.code);
  expect(row).toMatchObject({ discount_minor: discount, subtotal_minor: SUBTOTAL, total_minor: SUBTOTAL - discount });
});

test("a fixed amount is capped at the subtotal, and the card page asks for the discounted total", async ({ page }) => {
  const coupon = await createCoupon({ kind: "FIXED_AMOUNT", amountMinor: 3000 });
  await onReview(page);
  await applyCode(page, coupon.code);
  await expect(total(page)).toHaveText(formatPrice(SUBTOTAL - 3000));

  await chooseCard(page);
  await page.locator('[data-slot="place-order"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/payments\/test-gateway\//);
  await expect(page.locator('[data-slot="test-gateway-amount"]')).toHaveText(formatPrice(SUBTOTAL - 3000));
});

test("a 100% coupon leaves nothing to pay: no card, and the order is placed by cash", async ({ page }) => {
  const coupon = await createCoupon({ percent: 100 });
  await onReview(page);
  await applyCode(page, coupon.code);
  await expect(total(page)).toHaveText(formatPrice(0));

  const form = page.locator('[data-slot="place-order"]');
  await expect(form.locator('input[name="paymentMethod"][value="CARD"]')).toHaveCount(0);
  await expect(form.locator('[data-slot="payment-card-unavailable"]')).toContainText("nothing to pay");
  await expect(form.locator('[data-slot="cod-confirm"]')).toContainText("nothing is due on delivery");

  await placeOrder(page);
  await expect(page.locator('[data-slot="order-total"]')).toHaveText(formatPrice(0));
  await expect(page.locator('[data-slot="order-payment"]')).toContainText("Nothing to pay on delivery");
});

test("the code applies on the Arabic page, with the code kept left to right", async ({ page }) => {
  const coupon = await createCoupon({ percent: 10 });
  await onReview(page, "ar");
  await applyCode(page, coupon.code);
  const discount = Math.floor(SUBTOTAL / 10);
  await expect(discountRow(page)).toContainText(coupon.code);
  await expect(discountRow(page)).toContainText(formatPrice(discount, "ar"));
  await expect(discountRow(page).locator('bdi[dir="ltr"]')).toHaveText(coupon.code);
  await expectNoSeriousA11yIssues(page);
});

test("the review page with a coupon fits a phone screen in both languages (T051)", async ({ page }) => {
  const coupon = await createCoupon({ percent: 10 });
  await page.setViewportSize({ width: 375, height: 800 });
  await onReview(page, "ar");
  await applyCode(page, coupon.code);
  for (const locale of ["ar", "en"] as const) {
    await page.goto(`/${locale}/checkout/review`);
    await expect(discountRow(page)).toContainText(coupon.code);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, locale).toBeLessThanOrEqual(0);
  }
});
