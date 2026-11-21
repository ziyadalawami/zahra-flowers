import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { addFromProductPage } from "./helpers/cart";
import { createOrdersFor, customerWithCart } from "./helpers/checkout";
import { expect, logIn, PASSWORD, signUpAndVerify, sql, test } from "./helpers/users";

// specs/007-checkout US5: a read-only "My orders" page (FR-024, FR-024a).

// Each test signs up, verifies and logs in first.
test.describe.configure({ timeout: 90_000 });

async function newCustomer(page: Parameters<typeof signUpAndVerify>[0], locale: "en" | "ar" = "en") {
  const account = await signUpAndVerify(page, { locale });
  await logIn(page, { email: account.email });
  return account;
}

test("My orders lists the orders newest first, from the desktop and phone menus", async ({ page }) => {
  const account = await newCustomer(page);
  const [older, newer] = await createOrdersFor(account.email, { placedToday: 2 });
  await sql("update orders set placed_at = now() - interval '1 hour' where order_number = $1", [older]);

  await page.goto("/en");
  await page.getByRole("banner").getByRole("button", { name: `Account menu for ${account.name}` }).click();
  await page.getByRole("menuitem", { name: "My orders" }).click();
  await expect(page).toHaveURL(/\/en\/orders$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My orders");

  const cards = page.locator('[data-slot="order-card"]');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toHaveAttribute("href", `/en/orders/${newer}`);
  await expect(cards.nth(1)).toHaveAttribute("href", `/en/orders/${older}`);
  await expect(cards.nth(0)).toContainText(`${newer.slice(0, 4)}-${newer.slice(4)}`);
  await expect(cards.nth(0)).toContainText("Placed");
  await expect(cards.nth(0)).toContainText("Delivery");
  await expect(cards.nth(0).locator('[data-slot="order-status"]')).toHaveText("Pending");
  await expect(cards.nth(0).locator('[data-slot="price"]')).toBeVisible();

  // The list is read-only: no cancel, edit or reorder controls.
  await expect(page.locator("main").getByRole("button")).toHaveCount(0);
  await cards.nth(0).click();
  await expect(page).toHaveURL(new RegExp(`/en/orders/${newer}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Order ${newer.slice(0, 4)}-${newer.slice(4)}`);
  // A Pending order's page offers only "Cancel order" (specs/013-order-tracking-cancel FR-012); no edit or reorder.
  await expect(page.locator("main").getByRole("button")).toHaveCount(1);
  await expect(page.locator("main").getByRole("button", { name: "Cancel order" })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "My orders" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/en\/orders$/);
});

test("a new customer sees the empty state", async ({ page }) => {
  await newCustomer(page);
  await page.goto("/en/orders");
  const empty = page.locator('[data-slot="orders-empty"]');
  await expect(empty).toContainText("No orders yet");
  await expect(empty.getByRole("link", { name: "Go to the shop" })).toHaveAttribute("href", "/en/shop");
});

test("a logged-out visit goes to login with a note and comes back", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await page.goto("/en/orders");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Forders&reason=orders$/);
  await expect(page.locator('[data-slot="login-reason"]')).toContainText("Please log in to see your orders.");
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('form:has(input[name="password"]) button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/orders$/);
});

test("another customer's order, or no session, is a 404", async ({ page, browser, baseURL }) => {
  const owner = await customerWithCart(page, [["sunset-tulips", 1]]);
  const [number] = await createOrdersFor(owner.email, { placedToday: 1 });
  expect((await page.goto(`/en/orders/${number}`))?.status()).toBe(200);

  const other = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": "10.251.1.1" } });
  const otherPage = await other.newPage();
  expect((await otherPage.goto(`/en/orders/${number}`))?.status()).toBe(404);
  await newCustomer(otherPage);
  await addFromProductPage(otherPage, "sunset-tulips", 1);
  expect((await otherPage.goto(`/en/orders/${number}`))?.status()).toBe(404);
  expect((await otherPage.goto("/en/orders/not-a-number"))?.status()).toBe(404);
  await other.close();
});

test.describe("My orders accessibility", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`the orders page has no serious issues in ${locale}`, async ({ page }) => {
      const account = await newCustomer(page, locale);
      await createOrdersFor(account.email, { placedToday: 1 });
      await page.goto(`/${locale}/orders`);
      await expect(page.locator('[data-slot="order-card"]')).toHaveCount(1);
      await expectNoSeriousA11yIssues(page);
    });
  }
});
