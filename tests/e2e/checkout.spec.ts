import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { expectedTotalMinor, formatPrice, nameOf } from "./helpers/cart";
import {
  continueToReview,
  customerWithCart,
  DEFAULT_DETAILS,
  field,
  fillCheckoutDetails,
  findOrders,
  placeOrder,
  waitForHydration,
} from "./helpers/checkout";
import { expect, test } from "./helpers/users";

// specs/007-checkout US1: details → summary → place order (FR-003–FR-023, SC-001, SC-006).

// Each test signs up, verifies, logs in and fills a cart before checking out.
test.describe.configure({ timeout: 90_000 });

const LINES: [string, number][] = [
  ["sunset-tulips", 2],
  ["blush-rose-posy", 1],
];
const BADGE = '[data-slot="cart-count"]';

test.describe("checkout happy path (US1)", () => {
  test("a customer reviews the order, confirms cash on delivery and places it", async ({ page }) => {
    const account = await customerWithCart(page, LINES);

    await page.goto("/en/cart");
    await page.locator('[data-slot="cart-checkout"]').click();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Checkout");

    await fillCheckoutDetails(page);
    await continueToReview(page);

    const summary = page.locator('[data-slot="order-summary"]');
    const total = expectedTotalMinor(LINES.map(([slug, quantity]) => ({ slug, quantity })));
    for (const [slug] of LINES) await expect(summary).toContainText(nameOf(slug));
    await expect(summary.locator('[data-slot="checkout-total"]')).toHaveText(formatPrice(total));
    await expect(summary).toContainText(DEFAULT_DETAILS.recipientName);
    await expect(summary).toContainText(DEFAULT_DETAILS.addressCity);
    await expect(summary).toContainText("+966501234567");
    await expect(summary).toContainText("No gift message");
    // Since specs/015-card-payments (research R14) the payment choice is in the place-order form.
    await expect(page.locator('[data-slot="payment-method"]')).toContainText("Cash on delivery");

    // Missing confirmation: nothing is placed.
    await page.locator('[data-slot="place-order"] button[type="submit"]').click();
    await expect(page.locator('[data-slot="place-order-error"]')).toContainText("tick the box");
    expect(await findOrders(account.email)).toHaveLength(0);

    const number = await placeOrder(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thank you, your order is placed");
    await expect(page.locator('[data-slot="order-number"]')).toHaveText(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    await expect(page.locator('[data-slot="order-status"]')).toHaveText("Pending");
    await expect(page.locator('[data-slot="order-total"]')).toHaveText(formatPrice(total));
    await expect(page.locator(BADGE)).toHaveCount(0);

    const [order] = await findOrders(account.email);
    expect(order).toMatchObject({
      order_number: number,
      status: "PENDING",
      payment_method: "CASH_ON_DELIVERY",
      total_minor: total,
      delivery_date: DEFAULT_DETAILS.deliveryDate,
    });

    await page.goto("/en/cart");
    await expect(page.locator('[data-slot="cart-empty"]')).toBeVisible();
  });

  test("editing the details keeps the values and updates the summary", async ({ page }) => {
    await customerWithCart(page, [["sunset-tulips", 1]]);
    await page.goto("/en/checkout");
    await fillCheckoutDetails(page);
    await continueToReview(page);

    await page.getByRole("link", { name: "Edit details" }).click();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    await expect(field(page, "recipientName")).toHaveValue(DEFAULT_DETAILS.recipientName);
    await expect(field(page, "addressStreet")).toHaveValue(DEFAULT_DETAILS.addressStreet);
    await field(page, "addressCity").fill("Jeddah");
    await continueToReview(page);
    await expect(page.locator('[data-slot="summary-address"]')).toContainText("Jeddah");
  });

  test("the whole flow works in Arabic, right to left, with Western digits", async ({ page }) => {
    await customerWithCart(page, [["sunset-tulips", 1]], "ar");
    await page.goto("/ar/checkout");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await fillCheckoutDetails(page, { recipientName: "ليلى", recipientPhone: "٠٥٠١٢٣٤٥٦٧" });
    await continueToReview(page, "ar");

    const summary = page.locator('[data-slot="order-summary"]');
    await expect(summary).toContainText(nameOf("sunset-tulips", "ar"));
    await expect(summary).toContainText("0501234567");
    await expect(page.locator('[data-slot="payment-method"]')).toContainText("الدفع عند الاستلام");

    await placeOrder(page);
    await expect(page).toHaveURL(/\/ar\/orders\//);
    await expect(page.locator('[data-slot="order-status"]')).toHaveText("قيد الانتظار");
  });
});

test.describe("checkout accessibility (SC-006)", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`checkout, review and order pages have no serious issues in ${locale}`, async ({ page }) => {
      await customerWithCart(page, [["sunset-tulips", 1]], locale);

      await page.goto(`/${locale}/checkout`);
      await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
      await expect(field(page, "recipientName")).toHaveAttribute("aria-invalid", "true");
      await expectNoSeriousA11yIssues(page);

      await fillCheckoutDetails(page);
      await continueToReview(page, locale);
      // Reached by a client-side redirect: the streamed <title> lands just after the content.
      await expect(page).toHaveTitle(/\S/);
      await expectNoSeriousA11yIssues(page);

      await placeOrder(page);
      await expect(page).toHaveTitle(/\S/);
      await expectNoSeriousA11yIssues(page);
    });
  }
});

test.describe("gift message (US4)", () => {
  test("a message with Arabic, a line break and an emoji is kept exactly", async ({ page }) => {
    const account = await customerWithCart(page, [["sunset-tulips", 1]]);
    const message = "أفكر فيك دائمًا يا أمي\nWith love 🌷";
    await page.goto("/en/checkout");
    await fillCheckoutDetails(page, { giftMessage: message });
    await continueToReview(page);

    const gift = page.locator('[data-slot="summary-gift"]');
    await expect(gift).toHaveAttribute("dir", "auto");
    expect(await gift.innerText()).toBe(message);

    await placeOrder(page);
    await expect(page.locator('[data-slot="order-confirmation"]')).toContainText("With love 🌷");
    const [order] = await findOrders(account.email);
    expect(order.gift_message).toBe(message);
  });

  test("a message that is too long is refused and kept; a blank one is stored as none", async ({ page }) => {
    const account = await customerWithCart(page, [["sunset-tulips", 1]]);
    await page.goto("/en/checkout");
    const tooLong = "a".repeat(251);
    await fillCheckoutDetails(page, { giftMessage: tooLong });
    await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
    await expect(page.getByText("Please keep this to 250 characters or fewer.")).toBeVisible();
    await expect(field(page, "giftMessage")).toHaveValue(tooLong);

    await field(page, "giftMessage").fill("   \n  \n ");
    await continueToReview(page);
    await expect(page.locator('[data-slot="summary-gift"]')).toHaveText("No gift message");
    await placeOrder(page);
    const [order] = await findOrders(account.email);
    expect(order.gift_message).toBeNull();
  });

  test("the counter always shows what is left and is announced only near the limit", async ({ page }) => {
    await customerWithCart(page, [["sunset-tulips", 1]]);
    await page.goto("/en/checkout");
    await waitForHydration(page);
    const counter = page.locator('[data-slot="gift-counter"]');
    const live = page.locator('[data-slot="gift-counter-live"]');
    await expect(counter).toHaveText("250 characters left");
    await expect(live).toHaveAttribute("aria-live", "polite");

    await field(page, "giftMessage").fill("0123456789");
    await expect(counter).toHaveText("240 characters left");
    await expect(live).toHaveText("");

    await field(page, "giftMessage").fill("x".repeat(235));
    await expect(counter).toHaveText("15 characters left");
    await expect(live).toHaveText("15 characters left");
  });
});
