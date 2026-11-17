import type { Browser } from "@playwright/test";
import { addFromProductPage, nameOf } from "./helpers/cart";
import {
  continueToReview,
  customerWithCart,
  fillCheckoutDetails,
  findOrders,
  submitPlaceOrder,
  waitForHydration,
} from "./helpers/checkout";
import { linkPath, waitForEmail } from "./helpers/outbox";
import { expect, logIn, PASSWORD, randomIp, signUp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/007-checkout US2: only logged-in customers check out; guests log in (or sign up) and come
// back with their cart (FR-001, FR-002).

// Each test signs up, verifies, logs in and fills a cart before checking out.
test.describe.configure({ timeout: 90_000 });

/** A verified account whose saved cart holds `slug`, arranged in its own browser context. */
async function accountWithCart(browser: Browser, baseURL: string | undefined, slug: string) {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  await addFromProductPage(page, slug, 1);
  await context.close();
  return account;
}

async function deleteSessions(email: string): Promise<void> {
  await sql("delete from sessions where user_id = (select id from users where email = $1)", [email.toLowerCase()]);
}

for (const locale of ["en", "ar"] as const) {
  test(`a guest is sent to log in with a note, then reaches checkout with both carts (${locale})`, async ({
    page,
    browser,
    baseURL,
  }) => {
    const account = await accountWithCart(browser, baseURL, "blush-rose-posy");
    await addFromProductPage(page, "sunset-tulips", 1, locale);

    await page.goto(`/${locale}/cart`);
    await page.locator('[data-slot="cart-checkout"]').click();
    await expect(page).toHaveURL(
      new RegExp(`/${locale}/login\\?next=${encodeURIComponent(`/${locale}/checkout`)}&reason=checkout$`),
    );
    await expect(page.locator('[data-slot="login-reason"]')).toContainText(
      locale === "en" ? "Please log in to check out" : "يُرجى تسجيل الدخول لإتمام الطلب",
    );
    await expect(page.getByRole("link", { name: locale === "en" ? "Create an account" : "أنشئ حساباً" })).toBeVisible();

    await waitForHydration(page);
    await page.locator('input[name="email"]').fill(account.email);
    await page.locator('input[name="password"]').fill(PASSWORD);
    await page.locator('form:has(input[name="password"]) button[type="submit"]').click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/checkout$`));
    const list = page.locator('[data-slot="checkout-cart"]');
    await expect(list).toContainText(nameOf("sunset-tulips", locale));
    await expect(list).toContainText(nameOf("blush-rose-posy", locale));
  });
}

test("opening the review page directly as a guest redirects to login", async ({ page }) => {
  await page.goto("/en/checkout/review");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fcheckout%2Freview&reason=checkout$/);
});

test("a session that ends before saving the details sends the customer to log in and back", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await deleteSessions(account.email);
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fcheckout&reason=checkout$/);

  await waitForHydration(page);
  await page.locator('input[name="email"]').fill(account.email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('form:has(input[name="password"]) button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/checkout$/);
});

test("a session that ends before placing the order creates no order", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  await deleteSessions(account.email);
  await submitPlaceOrder(page);
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fcheckout%2Freview&reason=checkout$/);
  expect(await findOrders(account.email)).toHaveLength(0);
});

test("a guest who signs up and verifies reaches checkout with their guest cart", async ({ page }) => {
  await addFromProductPage(page, "sunset-tulips", 2);
  await page.goto("/en/checkout");
  await expect(page).toHaveURL(/\/en\/login\?/);

  const before = Date.now() - 1000;
  const account = await signUp(page);
  const email = await waitForEmail(account.email, "verification", { after: before });
  await page.goto(linkPath(email));
  await logIn(page, { email: account.email, next: "/en/checkout" });
  await expect(page).toHaveURL(/\/en\/checkout$/);
  await expect(page.locator('[data-slot="checkout-cart"]')).toContainText(nameOf("sunset-tulips"));
});
