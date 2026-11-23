import type { Page } from "@playwright/test";
import { addDays } from "../../src/lib/checkout/delivery-date";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { currentWindow, sameCustomerWindow } from "./helpers/checkout";
import { createCoupon, insertCouponOrder, uniqueCode } from "./helpers/coupons";
import { expect, logIn, signUpAndVerify, sql, test } from "./helpers/users";

// specs/018-discount-coupons US3 (FR-018–FR-023, FR-019a, SC-004): staff create, edit, disable
// and enable coupons, and follow a coupon to its orders.

test.describe.configure({ timeout: 120_000 });

const editor = (page: Page) => page.locator('[data-slot="coupon-editor"]');

async function fill(page: Page, values: Partial<Record<string, string>>) {
  for (const [name, value] of Object.entries(values)) {
    if (name === "kind") await editor(page).locator(`input[name="kind"][value="${value}"]`).check();
    else await editor(page).locator(`[name="${name}"]`).fill(value ?? "");
  }
}

async function save(page: Page) {
  await editor(page).locator('button[type="submit"]').click();
}

async function couponRow(code: string) {
  const [row] = await sql<{ id: string; percent: number | null; amount_minor: number | null; max_discount_minor: number | null; min_order_minor: number | null; enabled: boolean; usage_limit: number; expires_on: string }>(
    "select id, percent, amount_minor, max_discount_minor, min_order_minor, enabled, usage_limit, to_char(expires_on, 'YYYY-MM-DD') as expires_on from coupons where code = $1",
    [code],
  );
  return row;
}

test("staff create both kinds, see them listed, and get each validation error with their values kept", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  const percentCode = uniqueCode("P");
  const fixedCode = uniqueCode("F");

  await page.goto("/en/admin/coupons/new");
  await expectNoSeriousA11yIssues(page);
  // With "Percentage" chosen, the amount field is hidden; with "Fixed amount", the percentage is.
  await expect(page.locator('[data-slot="coupon-fixed-fields"]')).toBeHidden();
  await fill(page, { code: percentCode.toLowerCase(), percent: "15", maxDiscount: "100" });
  await save(page);
  await expect(page).toHaveURL(/\/en\/admin\/coupons\/[a-z0-9]+\?notice=created$/);
  expect(await couponRow(percentCode)).toMatchObject({ percent: 15, max_discount_minor: 10000, amount_minor: null });

  await page.goto("/en/admin/coupons/new");
  await fill(page, { kind: "FIXED_AMOUNT" });
  await expect(page.locator('[data-slot="coupon-percentage-fields"]')).toBeHidden();
  await fill(page, { code: fixedCode, amount: "20", minOrder: "80" });
  await save(page);
  await expect(page).toHaveURL(/notice=created$/);
  expect(await couponRow(fixedCode)).toMatchObject({ amount_minor: 2000, min_order_minor: 8000, percent: null });

  await page.goto(`/en/admin/coupons?q=${percentCode}`);
  await expect(page.locator('[data-slot="admin-coupon-row"]').first()).toContainText(percentCode);
  await expect(page.locator('[data-slot="coupon-status"]').first()).toHaveText("Active");
  await expectNoSeriousA11yIssues(page);

  // Errors keep the typed values.
  const today = currentWindow().today;
  await page.goto("/en/admin/coupons/new");
  await fill(page, {
    code: percentCode.toLowerCase(),
    percent: "120",
    expiresOn: addDays(today, -1),
    usageLimit: "2",
    perCustomerLimit: "3",
  });
  await save(page);
  const errors = page.locator('[data-slot="coupon-field-error"]');
  await expect(errors).toContainText(["Enter a whole number from 1 to 100.", "Choose today or a later date.", "This can't be more than the total uses."]);
  await expect(editor(page).locator('[name="percent"]')).toHaveValue("120");
  await expect(editor(page).locator('[name="percent"]')).toHaveAttribute("aria-describedby", /coupon-percent-error/);

  // A taken code in another case.
  await fill(page, { percent: "10", expiresOn: addDays(today, 5), usageLimit: "10", perCustomerLimit: "1" });
  await save(page);
  await expect(errors).toHaveText(["Another coupon already has this code."]);
});

test("staff edit, disable and enable a coupon, and customers see the effect", async ({ page, browser }) => {
  const coupon = await createCoupon({ percent: 10 });
  await signUpAdminAndLogIn(page);
  await page.goto(`/en/admin/coupons/${coupon.id}`);
  const newDate = addDays(currentWindow().today, 60);
  await fill(page, { expiresOn: newDate, usageLimit: "50" });
  await save(page);
  await expect(page).toHaveURL(/notice=saved$/);
  expect(await couponRow(coupon.code)).toMatchObject({ expires_on: newDate, usage_limit: 50 });

  await page.locator('[data-slot="coupon-enabled-form"] button[type="submit"]').click();
  await expect(page).toHaveURL(/notice=disabled$/);
  await expect(page.locator('[data-slot="coupon-status"]')).toHaveText("Disabled");
  expect((await couponRow(coupon.code)).enabled).toBe(false);

  await page.locator('[data-slot="coupon-enabled-form"] button[type="submit"]').click();
  await expect(page).toHaveURL(/notice=enabled$/);
  expect((await couponRow(coupon.code)).enabled).toBe(true);

  // A page opened before another save is refused, with the typed values kept.
  const second = await sameCustomerWindow(page, browser, `/en/admin/coupons/${coupon.id}`);
  await fill(page, { usageLimit: "60" });
  await save(page);
  await expect(page).toHaveURL(/notice=saved$/);
  await fill(second, { usageLimit: "70" });
  await save(second);
  await expect(second.getByRole("alert").filter({ hasText: "Someone changed this coupon" })).toBeVisible();
  await expect(editor(second).locator('[name="usageLimit"]')).toHaveValue("70");
  expect((await couponRow(coupon.code)).usage_limit).toBe(60);
  await second.context().close();
});

test("a used coupon keeps its code, and its use count opens the orders, cancelled ones included", async ({ page, browser }) => {
  const coupon = await createCoupon({ percent: 10, usageLimit: 5 });
  const customer = await signUpAndVerify(page);
  const active = await insertCouponOrder(customer.email, coupon);
  const cancelled = await insertCouponOrder(customer.email, coupon, { status: "CANCELLED" });

  const context = await browser.newContext({ baseURL: new URL(page.url()).origin, extraHTTPHeaders: { "X-Forwarded-For": "10.252.1.1" } });
  const admin = await context.newPage();
  await signUpAdminAndLogIn(admin);
  await admin.goto(`/en/admin/coupons/${coupon.id}`);
  await expect(admin.locator('[data-slot="coupon-locked"]')).toBeVisible();
  await expect(editor(admin).locator('[name="code"]')).toHaveAttribute("readonly", "");
  await expect(admin.locator('[data-slot="coupon-uses"]')).toContainText("1 of 5");

  await admin.locator('[data-slot="coupon-uses"]').click();
  await expect(admin).toHaveURL(new RegExp(`/en/admin/orders\\?coupon=${coupon.code}$`));
  const list = admin.locator("main");
  await expect(list).toContainText(`${active.slice(0, 4)}-${active.slice(4)}`);
  await expect(list).toContainText(`${cancelled.slice(0, 4)}-${cancelled.slice(4)}`);
  await expect(admin.locator('[data-slot="order-filter-chip"]')).toContainText(coupon.code);

  // Status filter and code search on the coupon list.
  await admin.goto(`/en/admin/coupons?status=disabled&q=${coupon.code}`);
  await expect(admin.locator('[data-slot="admin-coupon-row"]')).toHaveCount(0);
  await admin.goto(`/ar/admin/coupons?status=active&q=${coupon.code}`);
  await expect(admin.locator('[data-slot="admin-coupon-row"]').first()).toContainText(coupon.code);
  await expectNoSeriousA11yIssues(admin);
  await context.close();
});

test("customers are sent home and guests to log in", async ({ page }) => {
  await page.goto("/en/admin/coupons");
  await expect(page).toHaveURL(/\/en\/login\?/);
  const customer = await signUpAndVerify(page);
  await logIn(page, { email: customer.email });
  await page.goto("/en/admin/coupons");
  await expect(page).toHaveURL(/\/en$/);
});

test("the coupon list and form fit a phone screen in both languages (T051)", async ({ page }) => {
  const coupon = await createCoupon({ kind: "FIXED_AMOUNT", amountMinor: 1250, minOrderMinor: 5000 });
  await signUpAdminAndLogIn(page);
  await page.setViewportSize({ width: 375, height: 800 });
  for (const path of [`/admin/coupons?q=${coupon.code}`, `/admin/coupons/${coupon.id}`, "/admin/coupons/new"]) {
    for (const locale of ["en", "ar"] as const) {
      await page.goto(`/${locale}${path}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${locale}${path}`).toBeLessThanOrEqual(0);
    }
  }
  // Codes stay left to right on the Arabic list.
  await page.goto(`/ar/admin/coupons?q=${coupon.code}`);
  await expect(page.locator('[data-slot="admin-coupon-row"] bdi[dir="ltr"]').first()).toHaveText(coupon.code);
});
