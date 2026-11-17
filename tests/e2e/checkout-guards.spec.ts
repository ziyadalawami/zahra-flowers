import { nameOf } from "./helpers/cart";
import {
  continueToReview,
  customerWithCart,
  DEFAULT_DETAILS,
  field,
  fillCheckoutDetails,
  findOrders,
  sameCustomerWindow,
  submitPlaceOrder,
  waitForHydration,
} from "./helpers/checkout";
import { expect, logIn, signUpAndVerify, test } from "./helpers/users";

// specs/007-checkout US1 guards: empty cart, cart changed, double and parallel placement, field
// errors (FR-004, FR-009, FR-018, FR-020).

// Each test signs up, verifies, logs in and fills a cart before checking out.
test.describe.configure({ timeout: 90_000 });

test("an empty cart shows the empty state, and the cart page has no Checkout button", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  await page.goto("/en/checkout");
  await expect(page.locator('[data-slot="checkout-empty"]')).toBeVisible();
  await expect(page.locator('[data-slot="checkout-empty"]').getByRole("link")).toHaveAttribute("href", "/en/shop");
  await page.goto("/en/cart");
  await expect(page.locator('[data-slot="cart-checkout"]')).toHaveCount(0);
});

test("a cart changed after review is not ordered, and the summary refreshes", async ({ page, context }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);

  const other = await context.newPage();
  await other.goto("/en/cart");
  await waitForHydration(other);
  const input = other.locator('[data-slot="cart-line"] [data-slot="quantity-input"]');
  await input.fill("3");
  await input.press("Enter");
  await expect(other.locator('[data-slot="cart-summary"]')).toContainText("3 items");

  await submitPlaceOrder(page);
  const error = page.locator('[data-slot="place-order-error"]');
  await expect(error).toContainText("Your cart changed");
  await expect(error).toContainText(nameOf("sunset-tulips"));
  await expect(page.locator('[data-slot="order-summary"]')).toContainText("Quantity: 3");
  await expect(page.locator('input[name="codConfirmed"]')).not.toBeChecked();
  expect(await findOrders(account.email)).toHaveLength(0);
});

test("pressing Place order twice creates one order", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  await waitForHydration(page);
  await submitPlaceOrder(page, 2);
  await expect(page).toHaveURL(/\/orders\//);
  expect(await findOrders(account.email)).toHaveLength(1);
});

test("two pages placing the same draft at once create one order", async ({ page, browser }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  const second = await sameCustomerWindow(page, browser, "/en/checkout/review");

  await Promise.all([submitPlaceOrder(page), submitPlaceOrder(second)]);
  await expect(page).toHaveURL(/\/orders\//);
  await expect(second).toHaveURL(/\/orders\//);
  expect(new URL(page.url()).pathname).toBe(new URL(second.url()).pathname);
  expect(await findOrders(account.email)).toHaveLength(1);
});

test("invalid fields are marked, values are kept and the first one is focused", async ({ page }) => {
  await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page, { recipientName: "", recipientPhone: "12ab" });
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();

  await expect(field(page, "recipientName")).toHaveAttribute("aria-invalid", "true");
  await expect(field(page, "recipientName")).toBeFocused();
  await expect(field(page, "recipientPhone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("This field is required.")).toBeVisible();
  await expect(page.getByText("Enter a phone number with 7 to 15 digits")).toBeVisible();
  await expect(field(page, "recipientPhone")).toHaveValue("12ab");
  await expect(field(page, "addressStreet")).toHaveValue(DEFAULT_DETAILS.addressStreet);
});
