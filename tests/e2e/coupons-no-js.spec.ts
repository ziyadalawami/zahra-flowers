import type { Browser, Page } from "@playwright/test";
import { addDays } from "../../src/lib/checkout/delivery-date";
import { makeAdmin } from "./helpers/admin";
import { continueToReview, currentWindow, customerWithCart, fillCheckoutDetails } from "./helpers/checkout";
import { couponError, couponInput, couponOrders, createCoupon, discountRow, uniqueCode } from "./helpers/coupons";
import { expect, randomIp, sql, test } from "./helpers/users";

// specs/018-discount-coupons (constitution: every form works without JavaScript; T050). The
// account and cart are arranged with JavaScript on, in another context.

test.describe.configure({ timeout: 120_000 });

async function arrange(browser: Browser, baseURL: string | undefined, admin = false) {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: true, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  // The admin role takes effect on the next request (scripts/admin-role.ts).
  if (admin) await makeAdmin(account.email);
  const state = await context.storageState();
  await context.close();
  return browser.newContext({ baseURL, storageState: state, javaScriptEnabled: false, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
}

async function press(page: Page, intent: "apply" | "remove") {
  await page.locator(`[data-slot="coupon-form"] button[name="intent"][value="${intent}"]`).click();
}

test("customers apply, replace and remove a code and place an order without JavaScript", async ({ browser, baseURL }) => {
  const first = await createCoupon({ percent: 10 });
  const second = await createCoupon({ kind: "FIXED_AMOUNT", amountMinor: 500 });
  const context = await arrange(browser, baseURL);
  const page = await context.newPage();
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);

  await couponInput(page).fill("NOT-A-REAL-CODE");
  await press(page, "apply");
  await expect(couponError(page)).toContainText("isn't valid");
  await expect(couponInput(page)).toHaveValue("NOT-A-REAL-CODE");

  await couponInput(page).fill(first.code);
  await press(page, "apply");
  await expect(page).toHaveURL(/coupon=applied/);
  await expect(discountRow(page)).toContainText(first.code);

  await couponInput(page).fill(second.code);
  await press(page, "apply");
  await expect(page).toHaveURL(/coupon=replaced/);
  await expect(discountRow(page)).toContainText(second.code);

  await press(page, "remove");
  await expect(page).toHaveURL(/coupon=removed/);
  await expect(discountRow(page)).toHaveCount(0);

  await couponInput(page).fill(first.code);
  await press(page, "apply");
  await page.locator('input[name="codConfirmed"]').check();
  await page.locator('[data-slot="place-order"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/orders\/[0-9A-Z]{8}\?placed=1$/);
  expect(await couponOrders(first.code)).toHaveLength(1);
  await context.close();
});

test("staff create, edit and disable a coupon and filter orders by it without JavaScript", async ({ browser, baseURL }) => {
  const context = await arrange(browser, baseURL, true);
  const page = await context.newPage();
  const code = uniqueCode("N");

  await page.goto("/en/admin/coupons/new");
  const form = page.locator('[data-slot="coupon-editor"]');
  // Without JavaScript the type still switches the visible fields (CSS only).
  await form.locator('input[name="kind"][value="FIXED_AMOUNT"]').check();
  await form.locator('[name="code"]').fill(code);
  await form.locator('[name="amount"]').fill("7.50");
  await form.locator('[name="expiresOn"]').fill(addDays(currentWindow().today, 10));
  await form.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/notice=created$/);

  await form.locator('[name="usageLimit"]').fill("0");
  await form.locator('button[type="submit"]').click();
  await expect(page.locator('[data-slot="coupon-field-error"]')).toHaveText(["Enter a whole number from 1 to 1,000,000."]);
  await page.locator('[data-slot="coupon-editor"] [name="usageLimit"]').fill("25");
  await page.locator('[data-slot="coupon-editor"] button[type="submit"]').click();
  await expect(page).toHaveURL(/notice=saved$/);

  await page.locator('[data-slot="coupon-enabled-form"] button[type="submit"]').click();
  await expect(page).toHaveURL(/notice=disabled$/);
  const [row] = await sql<{ enabled: boolean; usage_limit: number; amount_minor: number }>(
    "select enabled, usage_limit, amount_minor from coupons where code = $1",
    [code],
  );
  expect(row).toEqual({ enabled: false, usage_limit: 25, amount_minor: 750 });

  await page.goto("/en/admin/orders");
  await page.locator('[name="coupon"]').fill(code.toLowerCase());
  await page.locator('[data-slot="order-list-filters"] button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`coupon=${code.toLowerCase()}`));
  await expect(page.locator('[data-slot="order-filter-chip"]')).toContainText(code);
  await context.close();
});
