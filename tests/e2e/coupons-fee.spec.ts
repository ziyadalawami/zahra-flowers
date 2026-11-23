import { formatPrice, priceOf } from "./helpers/cart";
import { continueToReview, customerWithCart, fillCheckoutDetails, placeOrder } from "./helpers/checkout";
import { applyCode, couponOrders, createCoupon, discountRow } from "./helpers/coupons";
import { resetDeliverySettings, setDeliveryFee } from "./helpers/delivery";
import { expect, test } from "./helpers/users";

// specs/018-discount-coupons US1 with a delivery fee (FR-005, FR-017, research R4, R10). Serial
// `catalog-mutating` project: it changes the global fee.

test.describe.configure({ timeout: 120_000 });

test.afterEach(async () => {
  await resetDeliverySettings({ capacity: 999 });
});

const SLUG = "flame-tulip";
const SUBTOTAL = priceOf(SLUG);

async function onReview(page: Parameters<typeof customerWithCart>[0]) {
  await customerWithCart(page, [[SLUG, 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
}

test("the fee is never discounted: a fixed coupon above the subtotal leaves exactly the fee", async ({ page }) => {
  await setDeliveryFee(1500);
  const coupon = await createCoupon({ kind: "FIXED_AMOUNT", amountMinor: SUBTOTAL + 5000 });
  await onReview(page);
  await applyCode(page, coupon.code);

  await expect(discountRow(page)).toContainText(formatPrice(SUBTOTAL));
  await expect(page.locator('[data-slot="checkout-total"]')).toHaveText(formatPrice(1500));

  await placeOrder(page);
  const [row] = await couponOrders(coupon.code);
  expect(row).toMatchObject({ subtotal_minor: SUBTOTAL, discount_minor: SUBTOTAL, delivery_fee_minor: 1500, total_minor: 1500 });
});

test("a total below the card minimum offers only cash, with a note", async ({ page }) => {
  // USD: the card minimum is 0.50. A fee of 0.30 after a full discount is below it.
  await setDeliveryFee(30);
  const coupon = await createCoupon({ percent: 100 });
  await onReview(page);
  await applyCode(page, coupon.code);
  await expect(page.locator('[data-slot="checkout-total"]')).toHaveText(formatPrice(30));

  const form = page.locator('[data-slot="place-order"]');
  await expect(form.locator('input[name="paymentMethod"][value="CARD"]')).toHaveCount(0);
  await expect(form.locator('[data-slot="payment-card-unavailable"]')).toContainText(formatPrice(50));
});
