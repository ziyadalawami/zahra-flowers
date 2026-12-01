import { addDays } from "../../src/lib/checkout/delivery-date";
import { formatPrice, priceOf } from "./helpers/cart";
import { continueToReview, currentWindow, customerWithCart, fillCheckoutDetails, waitForHydration } from "./helpers/checkout";
import {
  applyCode,
  couponError,
  couponInput,
  createCoupon,
  discountRow,
  insertCouponOrder,
  updateCoupon,
} from "./helpers/coupons";
import { expect, signUpAndVerify, test } from "./helpers/users";

// specs/018-discount-coupons US2 (FR-009, FR-012, FR-014, FR-019a, SC-003, SC-005): every refusal
// has its own message, the typed code stays, and guessing is limited.

test.describe.configure({ timeout: 120_000 });

const SLUG = "blush-rose-posy";
const PRICE = priceOf(SLUG);

type Page = Parameters<typeof customerWithCart>[0];

/** Another verified customer, signed up in a separate browser context so this page's session stays. */
async function otherCustomer(page: Page): Promise<string> {
  const browser = page.context().browser();
  if (!browser) throw new Error("No browser");
  const context = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    extraHTTPHeaders: { "X-Forwarded-For": `10.251.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
  });
  const account = await signUpAndVerify(await context.newPage());
  await context.close();
  return account.email;
}

async function changeQuantity(page: Page, slot: "quantity-decrease" | "quantity-increase", expected: number) {
  await page.goto("/en/cart");
  await waitForHydration(page);
  // The cart shows the new number at once and saves it once the taps stop: wait for the save.
  const saved = page.waitForResponse((response) => response.request().method() === "POST" && response.url().includes("/cart"));
  await page.locator(`[data-slot="${slot}"]`).first().click();
  await expect(page.locator('[data-slot="quantity-input"]').first()).toHaveValue(String(expected));
  await saved;
  await page.goto("/en/checkout/review");
}

async function onReview(page: Page, locale: "en" | "ar" = "en", quantity = 1) {
  const account = await customerWithCart(page, [[SLUG, quantity]], locale);
  await page.goto(`/${locale}/checkout`);
  await fillCheckoutDetails(page);
  await continueToReview(page, locale);
  await waitForHydration(page);
  return account;
}

async function expectRefused(page: Page, typed: string, message: string | RegExp) {
  await applyCode(page, typed);
  await expect(couponError(page)).toContainText(message);
  await expect(couponInput(page)).toHaveValue(typed);
  await expect(couponInput(page)).toHaveAttribute("aria-describedby", "coupon-error");
}

test("each refusal has its own message, keeps the typed code and keeps the applied coupon", async ({ page }) => {
  const today = currentWindow().today;
  const good = await createCoupon({ percent: 10 });
  const disabled = await createCoupon({ enabled: false });
  const expired = await createCoupon();
  await updateCoupon(expired.id, { expiresOn: addDays(today, -1) });
  const usedUp = await createCoupon({ usageLimit: 1 });
  const alreadyUsed = await createCoupon({ perCustomerLimit: 1 });
  const minimum = await createCoupon({ minOrderMinor: PRICE + 1000 });

  const account = await onReview(page);
  // One use by someone else, and one earlier use by this customer.
  await insertCouponOrder(await otherCustomer(page), usedUp);
  await insertCouponOrder(account.email, alreadyUsed);

  await applyCode(page, good.code);
  await expect(discountRow(page)).toContainText(good.code);

  await expectRefused(page, "NOPE-NOT-A-CODE", "isn't valid");
  await expectRefused(page, disabled.code, "isn't valid");
  await expectRefused(page, expired.code, "has expired");
  await expectRefused(page, alreadyUsed.code, "already used");
  await expectRefused(page, minimum.code, formatPrice(PRICE + 1000));
  await expect(couponError(page)).toContainText(formatPrice(1000));
  await expect(page.locator('[data-slot="coupon-keep-shopping"]')).toBeVisible();
  await expectRefused(page, "AB", "3 to 32");
  await expectRefused(page, usedUp.code, "used up");

  // The good coupon stayed applied through every failure.
  await expect(discountRow(page)).toContainText(good.code);
});

test("the 11th failed try within 15 minutes is refused, even with a valid code", async ({ page }) => {
  const good = await createCoupon();
  await onReview(page);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await applyCode(page, `WRONG-${attempt}-CODE`);
    await expect(couponError(page)).toContainText("isn't valid");
  }
  await expectRefused(page, good.code, "Too many codes");
  // The wait is the time until the oldest counted failure is 15 minutes old (specs/020 FR-019).
  await expect(couponError(page)).toContainText(/Try again in 1[45] minutes/);
  await expect(discountRow(page)).toHaveCount(0);
});

test("a coupon that stops applying is explained and leaves the total alone, then comes back", async ({ page }) => {
  const minimum = await createCoupon({ percent: 10, minOrderMinor: PRICE * 2 });
  const exhausted = await createCoupon({ percent: 10, usageLimit: 1 });
  await onReview(page, "en", 2);

  // Below the minimum after lowering the cart: notice, no discount; raising it brings it back.
  await applyCode(page, minimum.code);
  await expect(discountRow(page)).toContainText(minimum.code);
  await changeQuantity(page, "quantity-decrease", 1);
  await expect(page.locator('[data-slot="coupon-no-longer-applies"]')).toContainText(minimum.code);
  await expect(discountRow(page)).toHaveCount(0);
  await changeQuantity(page, "quantity-increase", 2);
  await expect(discountRow(page)).toContainText(minimum.code);

  // Used up by someone else after it was applied.
  await applyCode(page, exhausted.code);
  await expect(discountRow(page)).toContainText(exhausted.code);
  await insertCouponOrder(await otherCustomer(page), exhausted);
  await page.reload();
  await expect(page.locator('[data-slot="coupon-no-longer-applies"]')).toContainText("used up");
  await expect(discountRow(page)).toHaveCount(0);
});

test("refusals are worded in Arabic too", async ({ page }) => {
  const expired = await createCoupon();
  await updateCoupon(expired.id, { expiresOn: addDays(currentWindow().today, -1) });
  await onReview(page, "ar");
  await expectRefused(page, expired.code, "انتهت صلاحية");
  await expectRefused(page, "ZZZ-UNKNOWN", "غير صالح");
});
