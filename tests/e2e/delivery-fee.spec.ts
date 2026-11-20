import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { expectedTotalMinor, formatPrice } from "./helpers/cart";
import {
  continueToReview,
  createOrdersFor,
  customerWithCart,
  fillCheckoutDetails,
  findOrders,
  placeOrder,
  submitPlaceOrder,
} from "./helpers/checkout";
import { resetDeliverySettings, setDeliveryFee, setSlot } from "./helpers/delivery";
import { expect, test } from "./helpers/users";

// specs/012-delivery-slots-fee US3: the delivery fee on the cart, review and order views
// (FR-011–FR-015, SC-003). Serial `catalog-mutating` project: it changes the global fee.

test.describe.configure({ timeout: 120_000 });

test.afterEach(async () => {
  await resetDeliverySettings({ capacity: 999 });
});

const LINES = [{ slug: "sunset-tulips", quantity: 1 }] as const;

test("the fee shows on the cart, the review and the order, and the order keeps it", async ({ page }) => {
  await setDeliveryFee(500);
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  const subtotal = expectedTotalMinor(LINES);

  for (const locale of ["en", "ar"] as const) {
    await page.goto(`/${locale}/cart`);
    await expect(page.locator('[data-slot="charges-subtotal"]')).toHaveText(formatPrice(subtotal, locale));
    await expect(page.locator('[data-slot="charges-delivery-fee"]')).toHaveText(formatPrice(500, locale));
    await expect(page.locator('[data-slot="cart-total"]')).toHaveText(formatPrice(subtotal + 500, locale));
    await expectNoSeriousA11yIssues(page);
  }

  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  await expect(page.locator('[data-slot="checkout-total"]')).toHaveText(formatPrice(subtotal + 500));
  await expect(page.locator('[data-slot="place-order"]')).toContainText(formatPrice(subtotal + 500));
  const orderNumber = await placeOrder(page);

  const [order] = await findOrders(account.email);
  expect(order.delivery_fee_minor).toBe(500);
  expect(order.subtotal_minor + order.delivery_fee_minor).toBe(order.total_minor);

  // A later fee change never alters a placed order (FR-013).
  await setDeliveryFee(700);
  await page.goto(`/en/orders/${orderNumber}`);
  await expect(page.locator('[data-slot="charges-delivery-fee"]')).toHaveText(formatPrice(500));
  await expect(page.locator('[data-slot="order-total"]')).toHaveText(formatPrice(subtotal + 500));
  await expectNoSeriousA11yIssues(page);
});

test("a fee or slot-time change during review refreshes the summary with a notice", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  const subtotal = expectedTotalMinor(LINES);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page, { deliverySlot: "afternoon" });
  await continueToReview(page);

  await setDeliveryFee(900);
  await submitPlaceOrder(page);
  const error = page.locator('[data-slot="place-order-error"]');
  await expect(error).toContainText(`The delivery fee is now ${formatPrice(900)}.`);
  await expect(page.locator('[data-slot="checkout-total"]')).toHaveText(formatPrice(subtotal + 900));
  expect(await findOrders(account.email)).toHaveLength(0);

  await setSlot("AFTERNOON", { startMinute: 750 });
  await submitPlaceOrder(page);
  await expect(error).toContainText("The times of your delivery slot have changed.");
  expect(await findOrders(account.email)).toHaveLength(0);

  // Placing from the refreshed summary succeeds with the new fee and times.
  await placeOrder(page);
  const [order] = await findOrders(account.email);
  expect(order.delivery_fee_minor).toBe(900);
  expect(order.slot_start_minute).toBe(750);
});

test("a zero fee reads Free delivery, also on orders from before the feature", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  const subtotal = expectedTotalMinor(LINES);
  await page.goto("/en/cart");
  await expect(page.locator('[data-slot="charges-delivery-fee"]')).toHaveText("Free delivery");
  await expect(page.locator('[data-slot="cart-total"]')).toHaveText(formatPrice(subtotal));
  await page.goto("/ar/cart");
  await expect(page.locator('[data-slot="charges-delivery-fee"]')).toHaveText("توصيل مجاني");

  // An order without a slot and with the default fee, as placed before this feature (FR-015).
  const [number] = await createOrdersFor(account.email, { pending: 1 });
  await page.goto(`/en/orders/${number}`);
  await expect(page.locator('[data-slot="charges-delivery-fee"]')).toHaveText("Free delivery");
  await expect(page.locator('[data-slot="delivery-slot-text"]')).toHaveCount(0);
});
