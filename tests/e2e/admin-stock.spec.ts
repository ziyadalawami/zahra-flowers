import type { Browser, Locator, Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts, signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { readStock, setStock } from "./helpers/cart";
import { waitForHydration } from "./helpers/checkout";
import { expect, randomIp, sql, test } from "./helpers/users";

// specs/011-product-inventory US1 (FR-001–FR-004, research R8, tasks T013): staff set a starting
// stock on new products and change it on edits by a signed amount applied when saving. Runs in the
// serial `catalog-mutating` project; it changes only products it creates.

test.describe.configure({ mode: "serial", timeout: 120_000 });

const createdIds: string[] = [];

test.afterAll(async () => {
  await deleteTempProducts(createdIds);
});

async function tempProduct() {
  const product = await createTempProduct();
  createdIds.push(product.id);
  return product;
}

function form(page: Page): Locator {
  return page.locator('[data-slot="product-form"]');
}

function changeField(page: Page): Locator {
  return page.getByRole("textbox", { name: "Change stock by" });
}

async function openEdit(page: Page, id: string, locale: "en" | "ar" = "en"): Promise<void> {
  await page.goto(`/${locale}/admin/products/${id}`);
  await expect(form(page)).toBeVisible();
}

async function save(page: Page, locale: "en" | "ar" = "en"): Promise<void> {
  await form(page)
    .getByRole("button", { name: locale === "en" ? "Save product" : "حفظ المنتج" })
    .last()
    .click();
}

async function noJsAdmin(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const headers = { "X-Forwarded-For": randomIp() };
  const login = await browser.newContext({ baseURL, extraHTTPHeaders: headers });
  await signUpAdminAndLogIn(await login.newPage());
  const storageState = await login.storageState();
  await login.close();
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: headers, javaScriptEnabled: false, storageState });
  return context.newPage();
}

test("the add form asks for a starting stock (US1-6)", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin/products/new");
  const stock = page.getByRole("textbox", { name: "Stock", exact: true });
  await expect(stock).toBeVisible();
  await expect(stock).toHaveAttribute("required", "");
  await expect(page.getByText("How many you can sell now, from 0 to 9,999.")).toBeVisible();
  await expect(changeField(page)).toHaveCount(0);
});

test("a signed change is added to the stock, and out-of-range or malformed changes are refused (US1-1–US1-4)", async ({
  page,
}) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id);
  await waitForHydration(page);
  await expect(form(page).locator('[data-slot="current-stock"]')).toHaveText("In stock: 20");
  await expectNoSeriousA11yIssues(page);

  await changeField(page).fill("+5");
  await save(page);
  await expect(page).toHaveURL(new RegExp(`/en/admin/products/${product.id}\\?saved=1$`));
  await expect(form(page).locator('[data-slot="current-stock"]')).toHaveText("In stock: 25");
  await expect(changeField(page)).toHaveValue("");
  expect(await readStock(product.id)).toBe(25);

  // Below 0: refused with the current stock, and the other typed values are kept.
  await page.getByLabel("Name in English").fill(`${product.nameEn} kept`);
  await changeField(page).fill("-30");
  await save(page);
  await expect(form(page)).toContainText("That change would take the stock outside 0–9,999. There are 25 in stock now.");
  await expect(changeField(page)).toHaveValue("-30");
  await expect(changeField(page)).toBeFocused();
  await expect(page.getByLabel("Name in English")).toHaveValue(`${product.nameEn} kept`);
  expect(await readStock(product.id)).toBe(25);
  const [row] = await sql<{ name_en: string }>("select name_en from products where id = $1", [product.id]);
  expect(row.name_en).toBe(product.nameEn);

  for (const bad of ["2.5", "abc"]) {
    await changeField(page).fill(bad);
    // Both refusals show the same text, so wait for this save's own answer: a late answer would
    // remount the form and overwrite the next value typed.
    const answered = page.waitForResponse((response) => response.request().method() === "POST");
    await save(page);
    await answered;
    await expect(form(page)).toContainText("Enter a whole number with an optional + or −");
  }

  // The Unicode minus and an unsigned number both work.
  await changeField(page).fill("−4");
  await save(page);
  // The URL already ends in ?saved=1 from the first save, so wait for the new stock instead.
  await expect(form(page).locator('[data-slot="current-stock"]')).toHaveText("In stock: 21");
  expect(await readStock(product.id)).toBe(21);
});

test("orders placed while the form is open don't make the stock change stale (US1-5, FR-003)", async ({ page }) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id);
  await waitForHydration(page);
  // Two units sell meanwhile (an order, or another admin's change).
  await setStock(product.id, 18);
  await changeField(page).fill("+5");
  await save(page);
  await expect(page).toHaveURL(/\?saved=1$/);
  expect(await readStock(product.id)).toBe(23);
});

test("stock changes work without JavaScript and with Arabic digits", async ({ browser, baseURL }) => {
  const product = await tempProduct();
  const page = await noJsAdmin(browser, baseURL);
  await openEdit(page, product.id, "ar");
  await expect(form(page).locator('[data-slot="current-stock"]')).toHaveText("المتوفر في المخزون: 20");
  await page.getByRole("textbox", { name: "تعديل المخزون بمقدار" }).fill("٣");
  await save(page, "ar");
  await expect(page).toHaveURL(/\?saved=1$/);
  expect(await readStock(product.id)).toBe(23);
  await page.getByRole("textbox", { name: "تعديل المخزون بمقدار" }).fill("-100");
  await save(page, "ar");
  await expect(form(page)).toContainText("المتوفر الآن 23");
  expect(await readStock(product.id)).toBe(23);
  await page.context().close();
});

test("the Arabic edit form has no serious accessibility issues", async ({ page }) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id, "ar");
  await waitForHydration(page);
  await expectNoSeriousA11yIssues(page);
});
