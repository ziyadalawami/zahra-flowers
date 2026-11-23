import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { insertAddresses, setPhone } from "./helpers/account";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { formatPrice } from "./helpers/cart";
import { daysAgo, insertCustomer, insertOrder } from "./helpers/customers";
import { expect, logIn, signUpAndVerify, test } from "./helpers/users";

// specs/019-admin-customers-formatting US1–US3 (FR-001–FR-013, FR-022, SC-002, SC-006).

test.describe.configure({ timeout: 120_000 });

const ARABIC_INDIC = /[٠-٩۰-۹]/;
const ARABIC_DATE = /\d{1,2} (يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر) \d{4}/;

/** A lowercase token unique to one test, put in every name it creates so searches isolate them. */
function token(): string {
  return `t${randomBytes(4).toString("hex")}`;
}

/** The visible rows (cards on phones, table rows on wider screens). */
const rows = (page: Page) => page.locator('[data-slot="admin-customer-row"]:visible');
const row = (page: Page, email: string) => page.locator(`[data-slot="admin-customer-row"][data-customer-email="${email}"]:visible`);
const rowEmails = async (page: Page) => rows(page).evaluateAll((items) => items.map((item) => item.getAttribute("data-customer-email")));

/** A, B, C, D and a staff account, as in the spec's US1 independent test. */
async function arrangeCustomers(tag: string) {
  const email = (name: string) => `${name}.${tag}@example.com`;
  const accounts = {
    staff: email("staff"),
    a: email("a"),
    b: email("b"),
    c: email("c"),
    d: email("d"),
  };
  await insertCustomer({ name: `Staff ${tag}`, email: accounts.staff, isAdmin: true, createdAt: daysAgo(4) });
  await insertCustomer({ name: `Alice ${tag}`, email: accounts.a, createdAt: daysAgo(3) });
  await insertCustomer({ name: `Bilal ${tag}`, email: accounts.b, createdAt: daysAgo(2) });
  await insertCustomer({ name: `Carla ${tag}`, email: accounts.c, createdAt: daysAgo(1) });
  await insertCustomer({ name: `Dina ${tag}`, email: accounts.d, verified: false, createdAt: daysAgo(0, 5) });
  // A: delivered cash (paid) 80.00, paid card 50.00, cancelled unpaid 30.00 → 3 orders, 130.00 spent.
  const orders = {
    delivered: await insertOrder(accounts.a, { status: "DELIVERED", paymentStatus: "PAID", totalMinor: 8000, placedAt: daysAgo(3) }),
    card: await insertOrder(accounts.a, { status: "PREPARING", paymentMethod: "CARD", paymentStatus: "PAID", totalMinor: 5000, placedAt: daysAgo(2) }),
    cancelled: await insertOrder(accounts.a, { status: "CANCELLED", totalMinor: 3000, placedAt: daysAgo(1) }),
  };
  // B: a paid card order that was cancelled and refunded → 1 order, 0.00 spent.
  await insertOrder(accounts.b, { status: "CANCELLED", paymentMethod: "CARD", paymentStatus: "PAID", refundState: "REFUNDED", totalMinor: 4000 });
  return { accounts, orders };
}

test.describe("list", () => {
  test("shows each account's figures and labels, sorts three ways, in both languages (US1)", async ({ page }) => {
    const tag = token();
    const { accounts } = await arrangeCustomers(tag);
    await signUpAdminAndLogIn(page);

    await page.goto(`/en/admin/customers?q=${tag}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Customers");
    await expect(page.getByRole("navigation", { name: "Admin sections" }).getByRole("link", { name: "Customers" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator('[data-slot="admin-customer-count"]')).toHaveText("5 customers");

    await expect(row(page, accounts.a).locator('[data-slot="customer-orders"]')).toHaveText("3");
    await expect(row(page, accounts.a).locator('[data-slot="customer-spent"]')).toHaveText(formatPrice(13000));
    await expect(row(page, accounts.b).locator('[data-slot="customer-orders"]')).toHaveText("1");
    await expect(row(page, accounts.b).locator('[data-slot="customer-spent"]')).toHaveText(formatPrice(0));
    await expect(row(page, accounts.c).locator('[data-slot="customer-orders"]')).toHaveText("0");
    await expect(row(page, accounts.d)).toContainText("Not verified");
    await expect(row(page, accounts.staff)).toContainText("Staff");
    await expect(row(page, accounts.a)).not.toContainText("Not verified");

    // Newest first by default.
    expect(await rowEmails(page)).toEqual([accounts.d, accounts.c, accounts.b, accounts.a, accounts.staff]);
    await expectNoSeriousA11yIssues(page);

    await page.getByRole("link", { name: "Highest spending" }).click();
    await expect(page).toHaveURL(new RegExp(`/en/admin/customers\\?q=${tag}&sort=spent$`));
    expect((await rowEmails(page))[0]).toBe(accounts.a);
    await expect(page.getByRole("link", { name: "Highest spending" })).toHaveAttribute("aria-current", "true");

    await page.getByRole("link", { name: "Most orders" }).click();
    await expect(page).toHaveURL(/sort=orders/);
    // A (3), B (1), then the ties (0 orders) newest first.
    expect(await rowEmails(page)).toEqual([accounts.a, accounts.b, accounts.d, accounts.c, accounts.staff]);

    await page.goto(`/ar/admin/customers?q=${tag}`);
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(ARABIC_INDIC);
    await expect(row(page, accounts.a).locator('[data-slot="customer-joined"]')).toHaveText(ARABIC_DATE);
    await expect(row(page, accounts.a).locator('[data-slot="customer-spent"]')).toHaveText(formatPrice(13000, "ar"));
    await expect(row(page, accounts.d)).toContainText("غير مؤكد");
    await expectNoSeriousA11yIssues(page);
  });

  test("pages 25 at a time and keeps the sort (FR-004, FR-010)", async ({ page }) => {
    const tag = token();
    for (let index = 0; index < 26; index += 1) {
      await insertCustomer({ name: `Paged ${tag} ${index}`, email: `p${index}.${tag}@example.com`, createdAt: daysAgo(0, index) });
    }
    await signUpAdminAndLogIn(page);
    await page.goto(`/en/admin/customers?q=${tag}&sort=orders`);
    await expect(rows(page)).toHaveCount(25);
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(new RegExp(`q=${tag}&sort=orders&page=2`));
    await expect(rows(page)).toHaveCount(1);
    // A page past the end shows the last page.
    await page.goto(`/en/admin/customers?q=${tag}&page=9`);
    await expect(rows(page)).toHaveCount(1);
  });

  test("refuses logged-out visitors and customers (FR-001, SC-006)", async ({ page }) => {
    const customer = await signUpAndVerify(page);
    const user = await insertCustomer({ name: "Someone", email: `someone.${token()}@example.com` });
    const paths = ["/admin/customers", `/admin/customers/${user}`];

    await page.context().clearCookies();
    for (const path of paths) {
      await page.goto(`/en${path}`);
      await expect(page, path).toHaveURL(/\/en\/login\?/);
      expect(new URL(page.url()).searchParams.get("reason"), path).toBe("admin");
    }

    await logIn(page, { email: customer.email });
    for (const path of paths) {
      await page.goto(`/en${path}`);
      await expect(page, path).toHaveURL(/\/en$/);
    }
  });
});

test.describe("search", () => {
  test("finds by part of a name or email, in either language and case (US2)", async ({ page }) => {
    const tag = token();
    const sara = `sara.${tag}@example.com`;
    const arabic = `arabic.${tag}@example.com`;
    const omar = `omar.k.${tag}@example.com`;
    await insertCustomer({ name: `Sara${tag} Ahmed`, email: sara });
    await insertCustomer({ name: `سارة${tag} علي`, email: arabic });
    await insertCustomer({ name: `Omar ${tag}`, email: omar });
    await signUpAdminAndLogIn(page);

    const search = async (text: string) => {
      await page.goto("/en/admin/customers");
      await page.getByLabel("Search by name or email").fill(text);
      await page.locator('[data-slot="customer-list-filters"]').getByRole("button", { name: "Search" }).click();
      await expect(page).toHaveURL(/q=/);
    };

    await search(`sara${tag}`);
    expect(await rowEmails(page)).toEqual([sara]);
    await search(`  SARA${tag.toUpperCase()}  `);
    expect(await rowEmails(page)).toEqual([sara]);
    await search(`سارة${tag}`);
    expect(await rowEmails(page)).toEqual([arabic]);
    await search(`omar.k.${tag}`);
    expect(await rowEmails(page)).toEqual([omar]);
    await search(`${tag}@example.com`);
    expect((await rowEmails(page)).sort()).toEqual([arabic, omar, sara].sort());

    // A typed % is literal: nothing matches it.
    await search(`sara${tag}%`);
    await expect(rows(page)).toHaveCount(0);

    // No match: a message with a way back.
    await search(`zzzz${tag}`);
    await expect(page.locator('[data-slot="admin-customer-empty"]')).toContainText(`No customers match “zzzz${tag}”.`);
    await page.locator('[data-slot="admin-customer-empty"]').getByRole("link", { name: "Clear search" }).click();
    await expect(page).toHaveURL(/\/en\/admin\/customers$/);

    // Too long: refused with a message, the full list stays.
    await page.goto(`/en/admin/customers?q=${"a".repeat(101)}`);
    await expect(page.locator("#customer-search-error")).toHaveText("Search for at most 100 characters.");
    await expect(page.getByLabel("Search by name or email")).toHaveAttribute("aria-invalid", "true");
    await expect(rows(page).first()).toBeVisible();

    // Sorting keeps the search.
    await page.goto(`/en/admin/customers?q=${tag}`);
    await page.getByRole("link", { name: "Most orders" }).click();
    await expect(page).toHaveURL(new RegExp(`q=${tag}&sort=orders`));
    expect(await rows(page).count()).toBe(3);
  });
});

test.describe("customer page", () => {
  test("shows the details, the same figures and every order (US3, SC-002)", async ({ page }) => {
    const tag = token();
    const { accounts, orders } = await arrangeCustomers(tag);
    await setPhone(accounts.a, null);
    await insertAddresses(accounts.a, 1);
    await signUpAdminAndLogIn(page);

    await page.goto(`/en/admin/customers?q=${tag}`);
    await row(page, accounts.a).getByRole("link", { name: `Alice ${tag}` }).click();
    await expect(page).toHaveURL(/\/en\/admin\/customers\/[^/?]+$/);
    const customerUrl = page.url();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Alice ${tag}`);

    const detail = page.locator('[data-slot="admin-customer-detail"]');
    await expect(detail.locator('[data-slot="customer-orders"]')).toHaveText("3");
    await expect(detail.locator('[data-slot="customer-spent"]')).toContainText(formatPrice(13000));
    await expect(detail.locator('[data-slot="customer-phone"]')).toHaveText("Not given");
    await expect(detail.locator('[data-slot="customer-language"]')).toHaveText("English");
    await expect(detail).toContainText(accounts.a);
    // Saved addresses are never shown (FR-022).
    await expect(page.locator("main")).not.toContainText("Test Street");

    // Every order, newest first, each linking to its admin page.
    const orderRows = page.locator('[data-slot="admin-order-row"]:visible');
    expect(await orderRows.evaluateAll((items) => items.map((item) => item.getAttribute("data-order-number")))).toEqual([
      orders.cancelled,
      orders.card,
      orders.delivered,
    ]);
    await orderRows.first().getByRole("link").first().click();
    await expect(page).toHaveURL(new RegExp(`/en/admin/orders/${orders.cancelled}$`));

    // The order page links back to the customer (FR-013).
    await page.getByRole("link", { name: `View customer Alice ${tag}` }).click();
    await expect(page).toHaveURL(customerUrl);

    await setPhone(accounts.a, "+966500000001");
    await page.reload();
    await expect(detail.locator('[data-slot="customer-phone"]')).toHaveText("+966500000001");
    await expectNoSeriousA11yIssues(page);

    // Arabic: Western digits and Arabic month names.
    await page.goto(customerUrl.replace("/en/", "/ar/"));
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(ARABIC_INDIC);
    await expect(detail.locator('[data-slot="customer-joined"]')).toHaveText(ARABIC_DATE);
    await expectNoSeriousA11yIssues(page);
  });

  test("shows an empty order list, the account language, and 404 for an unknown id (US3)", async ({ page }) => {
    const tag = token();
    const id = await insertCustomer({ name: `Empty ${tag}`, email: `empty.${tag}@example.com`, locale: "ar" });
    await signUpAdminAndLogIn(page);

    await page.goto(`/en/admin/customers/${id}`);
    await expect(page.locator('[data-slot="customer-language"]')).toHaveText("العربية");
    await expect(page.locator('[data-slot="customer-orders-count"]')).toHaveText("No orders");
    await expect(page.locator("main")).toContainText("There are no orders yet.");

    await page.goto("/en/admin/customers/unknown-customer");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  });
});
