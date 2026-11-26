import { execFileSync } from "node:child_process";
import type { Page } from "@playwright/test";
import { ageSessions, makeAdmin, removeAdmin, signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { createOrdersFor } from "./helpers/checkout";
import { createCoupon } from "./helpers/coupons";
import { captureForm, replayForm } from "./helpers/replay";
import { expect, logIn, PASSWORD, randomIp, signUp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/008-admin-panel US1 (FR-001–FR-006, SC-001). Runs in the parallel `chromium` project, so
// it only reads existing catalog rows and never creates or deletes products.

// Each test signs up and verifies a fresh admin first, which is slow under parallel load.
test.describe.configure({ timeout: 90_000 });

async function adminPaths(orderNumber: string): Promise<string[]> {
  const [product] = await sql<{ id: string }>("select id from products order by position limit 1");
  const [category] = await sql<{ id: string }>("select id from categories order by position limit 1");
  const [occasion] = await sql<{ id: string }>("select id from occasions order by position limit 1");
  const [customer] = await sql<{ id: string }>(
    "select u.id from users u join orders o on o.user_id = u.id where o.order_number = $1",
    [orderNumber],
  );
  const coupon = await createCoupon();
  // Any review id works: the page refuses before it reads the review (specs/020 contracts/admin-entries.md).
  const reviewId = "rev0000000000000000000000";
  return [
    "/admin",
    "/admin/orders",
    `/admin/orders/${orderNumber}`,
    "/admin/delivery",
    "/admin/products",
    "/admin/products/new",
    `/admin/products/${product.id}`,
    "/admin/categories",
    `/admin/categories/${category.id}`,
    "/admin/occasions",
    `/admin/occasions/${occasion.id}`,
    "/admin/reviews",
    `/admin/reviews/${reviewId}`,
    "/admin/coupons",
    "/admin/coupons/new",
    `/admin/coupons/${coupon.id}`,
    "/admin/customers",
    `/admin/customers/${customer.id}`,
  ];
}

/** Fills the login form already on screen and waits to leave it. */
async function logInHere(page: Page, email: string): Promise<void> {
  await page.getByLabel(/^(Email|البريد الإلكتروني)$/).fill(email);
  await page.getByLabel(/^(Password|كلمة المرور)$/).fill(PASSWORD);
  await page.getByRole("button", { name: /^(Log in|تسجيل الدخول)$/ }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

function runRoleScript(args: string[]): { status: number; output: string } {
  try {
    const output = execFileSync(process.execPath, ["--import", "tsx", "scripts/admin-role.ts", ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    return { status: 0, output };
  } catch (error) {
    const failure = error as { status: number; stdout: string; stderr: string };
    return { status: failure.status, output: `${failure.stdout}${failure.stderr}` };
  }
}

test("a logged-out visitor is sent to log in and comes back after logging in as an admin (US1-5)", async ({
  page,
}) => {
  const account = await signUpAndVerify(page);
  await makeAdmin(account.email);
  await page.context().clearCookies();

  await page.goto("/ar/admin/orders?status=PENDING");
  await expect(page).toHaveURL(/\/ar\/login\?/);
  await expect(page.locator('[data-slot="login-reason"]')).toContainText("لوحة الإدارة");
  await logInHere(page, account.email);
  await expect(page).toHaveURL(/\/ar\/admin\/orders\?status=PENDING$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("every admin page refuses logged-out visitors and customers (SC-001)", async ({ page }) => {
  test.setTimeout(120_000);
  const customer = await signUpAndVerify(page);
  const [orderNumber] = await createOrdersFor(customer.email, { pending: 1 });
  const paths = await adminPaths(orderNumber);

  await page.context().clearCookies();
  for (const path of paths) {
    await page.goto(`/en${path}`);
    await expect(page, path).toHaveURL(/\/en\/login\?/);
    expect(new URL(page.url()).searchParams.get("reason"), path).toBe("admin");
    expect(new URL(page.url()).searchParams.get("next"), path).toBe(`/en${path}`);
  }

  await logIn(page, { email: customer.email });
  for (const path of paths) {
    await page.goto(`/en${path}`);
    await expect(page, path).toHaveURL(/\/en$/);
  }
  // No "Admin panel" link for customers (FR-004).
  await page.getByRole("button", { name: /Account menu/ }).click();
  await expect(page.getByRole("menuitem", { name: "Admin panel" })).toHaveCount(0);
});

test("admins see the panel in both languages and the account menu link (US1-3, US1-4)", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en");
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("menuitem", { name: "Admin panel" }).click();
  await expect(page).toHaveURL(/\/en\/admin$/);
  const nav = page.getByRole("navigation", { name: "Admin sections" });
  // The first tab, Dashboard, is the panel's home (specs/022-admin-dashboard FR-001).
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  for (const name of ["Orders", "Delivery", "Products", "Categories", "Occasions"]) {
    await expect(nav.getByRole("link", { name })).toBeVisible();
  }
  await expectNoSeriousA11yIssues(page);

  await page.goto("/ar/admin");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("لوحة المعلومات");
  await expect(page.getByRole("navigation", { name: "أقسام الإدارة" })).toBeVisible();
  await expectNoSeriousA11yIssues(page);

  // The phone menu has the link too.
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/en");
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("link", { name: "Admin panel" })).toBeVisible();
});

test("an admin login older than 12 hours must log in again; the storefront keeps working (FR-003a)", async ({
  page,
}) => {
  const admin = await signUpAdminAndLogIn(page);
  await ageSessions(admin.email, 13);

  await page.goto("/en/cart");
  await expect(page).toHaveURL(/\/en\/cart$/);
  await page.goto("/en/orders");
  await expect(page).toHaveURL(/\/en\/orders$/);

  await page.goto("/en/admin/products");
  await expect(page).toHaveURL(/\/en\/login\?/);
  expect(new URL(page.url()).searchParams.get("reason")).toBe("adminReauth");
  await expect(page.locator('[data-slot="login-reason"]')).toContainText("log in again");
  await logInHere(page, admin.email);
  await expect(page).toHaveURL(/\/en\/admin\/products$/);

  // The replaced session was revoked through Better Auth (research R2).
  const [{ count }] = await sql<{ count: string }>(
    "select count(*) from sessions where user_id = $1 and created_at < now() - interval '12 hours'",
    [admin.id],
  );
  expect(Number(count)).toBe(0);
});

test("granting the role takes effect on the next request, without logging out (specs/020 FR-003)", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  await page.goto("/en/admin");
  await expect(page).toHaveURL(/\/en$/);
  await makeAdmin(account.email);
  await page.goto("/en/admin");
  await expect(page).toHaveURL(/\/en\/admin$/);
});

test("an admin action sent with a login older than 12 hours is refused (specs/020 US1-4)", async ({
  page,
  browser,
  baseURL,
}) => {
  const admin = await signUpAdminAndLogIn(page);
  const coupon = await createCoupon();
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const noJs = await context.newPage();
  await noJs.goto(`/en/admin/coupons/${coupon.id}`);
  const form = noJs.locator('[data-slot="coupon-enabled-form"]');
  const captured = await captureForm(form, form.locator('button[type="submit"]').last());
  const before = await sql<{ enabled: boolean; version: number }>("select enabled, version from coupons where id = $1", [coupon.id]);

  await ageSessions(admin.email, 13);
  const response = await replayForm(noJs.request, captured);
  expect(response.status()).toBe(303);
  expect(response.headers().location ?? "").toContain("reason=adminReauth");
  expect(await sql("select enabled, version from coupons where id = $1", [coupon.id])).toEqual(before);
  await context.close();
});

test("removing the role takes effect on the next request (US1-8)", async ({ page }) => {
  const admin = await signUpAdminAndLogIn(page);
  await page.goto("/en/admin");
  await expect(page).toHaveURL(/\/en\/admin$/);
  await removeAdmin(admin.email);
  await page.goto("/en/admin/orders");
  await expect(page).toHaveURL(/\/en$/);
});

test("a customer's forged admin change is refused and changes nothing (US1-7, SC-001)", async ({
  page,
  browser,
}) => {
  const owner = await signUpAndVerify(page, { name: "Owner" });
  const [orderNumber] = await createOrdersFor(owner.email, { pending: 1 });
  await signUpAdminAndLogIn(page);

  // Read the real status form, as the admin sees it, then send it as a customer.
  await page.goto(`/en/admin/orders/${orderNumber}`);
  const form = page.locator('[data-slot="order-status-form"]');
  await form.getByRole("radio", { name: "Delivered" }).check();
  const fields = await form.evaluate((element) =>
    Array.from(new FormData(element as HTMLFormElement).entries()).map(([name, value]) => [name, String(value)]),
  );

  const customerContext = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const customerPage = await customerContext.newPage();
  const customer = await signUpAndVerify(customerPage);
  await logIn(customerPage, { email: customer.email });
  const response = await customerPage.request.post(`/en/admin/orders/${orderNumber}`, {
    multipart: Object.fromEntries(fields.map(([name, value]) => [name, value])),
    maxRedirects: 0,
  });
  expect(response.status()).toBeLessThan(500);

  // Logged out, the same post is refused too.
  await customerContext.clearCookies();
  await customerPage.request.post(`/en/admin/orders/${orderNumber}`, {
    multipart: Object.fromEntries(fields.map(([name, value]) => [name, value])),
    maxRedirects: 0,
  });
  await customerContext.close();

  const [order] = await sql<{ status: string }>("select status::text as status from orders where order_number = $1", [
    orderNumber,
  ]);
  expect(order.status).toBe("PENDING");
  const [{ count }] = await sql<{ count: string }>(
    "select count(*) from order_status_changes c join orders o on o.id = c.order_id where o.order_number = $1",
    [orderNumber],
  );
  expect(Number(count)).toBe(0);
});

test("the role script grants, revokes and refuses as documented (FR-005)", async ({
  page,
}) => {
  // Each run starts Node with tsx, which is slow while other workers build pages.
  test.setTimeout(120_000);
  const verified = await signUpAndVerify(page);
  const unverified = await signUp(page);

  const granted = runRoleScript(["grant", verified.email.toUpperCase()]);
  expect(granted.status).toBe(0);
  expect(granted.output).toMatch(/^Admin role granted to user \S+\.$/m);
  expect(granted.output).not.toContain(verified.email);

  const again = runRoleScript(["grant", verified.email]);
  expect(again.status).toBe(0);
  expect(again.output).toMatch(/is already an admin\./);

  const revoked = runRoleScript(["revoke", verified.email]);
  expect(revoked.status).toBe(0);
  expect(revoked.output).toMatch(/^Admin role removed from user \S+\.$/m);

  const notVerified = runRoleScript(["grant", unverified.email]);
  expect(notVerified.status).toBe(1);
  expect(notVerified.output).toContain("That account's email is not verified; nothing changed.");

  const unknown = runRoleScript(["grant", `nobody-${Date.now()}@example.com`]);
  expect(unknown.status).toBe(1);
  expect(unknown.output).toContain("No account with that email.");

  expect(runRoleScript([]).status).toBe(2);
  expect(runRoleScript(["promote", verified.email]).status).toBe(2);

  const [row] = await sql<{ is_admin: boolean }>("select is_admin from users where email = $1", [
    unverified.email.toLowerCase(),
  ]);
  expect(row.is_admin).toBe(false);
});
