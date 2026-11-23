import type { Browser, Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { continueToReview, customerWithCart, fillCheckoutDetails, placeOrder } from "./helpers/checkout";
import { setOrderStatus } from "./helpers/orders";
import { waitForEmail } from "./helpers/outbox";
import { expect, PASSWORD, randomIp, test } from "./helpers/users";

// specs/019-admin-customers-formatting US4, research R10 (check 4): every Arabic page and email
// shows Western digits (FR-014) and dates with Arabic month names, never numeric (FR-017).

test.describe.configure({ timeout: 300_000 });

const ARABIC_INDIC = /[٠-٩۰-۹]/;
const NUMERIC_DATE = /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/;
const ARABIC_DATE = /\d{1,2} (يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر) \d{4}/;

/** The header and main text of an Arabic page, checked for digits and numeric dates. */
async function arabicPageText(page: Page, path: string): Promise<string> {
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  const text = `${await page.getByRole("banner").innerText()}\n${await page.locator("main").innerText()}`;
  expect(text, path).not.toMatch(ARABIC_INDIC);
  expect(text, path).not.toMatch(NUMERIC_DATE);
  return text;
}

/** Checks one email's html and text the same way. */
function expectArabicEmail(email: { html: string; text: string }, label: string, { hasDate = false } = {}): void {
  for (const body of [email.html, email.text]) {
    expect(body, label).not.toMatch(ARABIC_INDIC);
    expect(body, label).not.toMatch(NUMERIC_DATE);
    if (hasDate) expect(body, label).toMatch(ARABIC_DATE);
  }
}

async function newContextPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  return context.newPage();
}

test("Arabic pages and emails use Western digits and Arabic month names (US4)", async ({ page, browser }) => {
  const before = Date.now() - 1000;

  // A customer who signed up on /ar/signup, with an order placed from the Arabic checkout.
  const customer = await customerWithCart(page, [["sunset-tulips", 2]], "ar");
  await page.goto("/ar/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page, "ar");
  await arabicPageText(page, "/ar/checkout/review");
  const orderNumber = await placeOrder(page);

  // Staff move it to Preparing, which sends the status email.
  const admin = await newContextPage(browser);
  await signUpAdminAndLogIn(admin);
  await setOrderStatus(admin, orderNumber, "Preparing");

  // Storefront pages.
  await arabicPageText(page, "/ar/shop");
  await arabicPageText(page, "/ar/products/sunset-tulips");
  await arabicPageText(page, "/ar/cart");
  expect(await arabicPageText(page, `/ar/orders/${orderNumber}`)).toMatch(ARABIC_DATE);
  expect(await arabicPageText(page, "/ar/orders")).toMatch(ARABIC_DATE);

  // Admin pages.
  for (const path of ["/ar/admin", "/ar/admin/products", "/ar/admin/delivery", "/ar/admin/coupons", "/ar/admin/reviews"]) {
    await arabicPageText(admin, path);
  }
  expect(await arabicPageText(admin, "/ar/admin/orders")).toMatch(ARABIC_DATE);
  expect(await arabicPageText(admin, `/ar/admin/orders/${orderNumber}`)).toMatch(ARABIC_DATE);
  await admin.goto(`/ar/admin/customers?q=${encodeURIComponent(customer.email)}`);
  const row = admin.locator(`[data-slot="admin-customer-row"][data-customer-email="${customer.email}"]:visible`);
  await expect(row.locator('[data-slot="customer-joined"]')).toHaveText(ARABIC_DATE);
  expect(await arabicPageText(admin, admin.url().replace(/^https?:\/\/[^/]+/, ""))).toMatch(ARABIC_DATE);
  await row.getByRole("link").first().click();
  await expect(admin).toHaveURL(/\/ar\/admin\/customers\/[^/?]+$/);
  expect(await arabicPageText(admin, admin.url().replace(/^https?:\/\/[^/]+/, ""))).toMatch(ARABIC_DATE);

  // A password reset requested from the Arabic page (logged out, in its own browser).
  const guest = await newContextPage(browser);
  await guest.goto("/ar/forgot-password");
  await expect(guest.locator('[data-slot="cart-toasts"]')).toBeAttached();
  await guest.waitForFunction(() => document.readyState === "complete");
  await guest.getByLabel("البريد الإلكتروني").fill(customer.email);
  await guest.locator("main form button[type=submit]").click();
  await expect(guest.getByRole("main").getByRole("status")).toBeVisible();

  // A password change from the Arabic account page.
  await page.goto("/ar/account#password");
  const section = page.locator("#password");
  await section.locator('input[name="currentPassword"]').fill(PASSWORD);
  await section.locator('input[name="newPassword"]').fill("new-flowers-456");
  await section.locator('button[type="submit"]').click();
  await expect(section.getByRole("status")).toBeVisible();

  // All five Arabic emails.
  expectArabicEmail(await waitForEmail(customer.email, "verification", { after: before }), "verification");
  expectArabicEmail(await waitForEmail(customer.email, "passwordReset", { after: before }), "passwordReset");
  expectArabicEmail(await waitForEmail(customer.email, "passwordChanged", { after: before }), "passwordChanged", { hasDate: true });
  expectArabicEmail(await waitForEmail(customer.email, "orderConfirmation", { after: before, orderNumber }), "orderConfirmation", {
    hasDate: true,
  });
  expectArabicEmail(
    await waitForEmail(customer.email, "orderStatus", { after: before, orderNumber, status: "PREPARING" }),
    "orderStatus",
    { hasDate: true },
  );
});
