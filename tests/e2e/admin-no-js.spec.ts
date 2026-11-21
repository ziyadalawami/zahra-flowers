import type { Browser, Locator, Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts, makePhoto, productBySlug, signUpAdminAndLogIn } from "./helpers/admin";
import { createOrdersFor } from "./helpers/checkout";
import { expect, randomIp, sql, test } from "./helpers/users";

// specs/008-admin-panel FR-025 (every admin task works without JavaScript), T087. Runs in the
// serial `catalog-mutating` project. The login itself happens with JavaScript (the auth forms
// are outside this feature); the session is then copied into a context without it.

test.describe.configure({ mode: "serial", timeout: 120_000 });

const createdIds: string[] = [];

test.afterAll(async () => {
  await deleteTempProducts(createdIds);
});

async function noJsAdmin(browser: Browser, baseURL: string | undefined): Promise<{ page: Page; email: string }> {
  const headers = { "X-Forwarded-For": randomIp() };
  const login = await browser.newContext({ baseURL, extraHTTPHeaders: headers });
  const loginPage = await login.newPage();
  const { email } = await signUpAdminAndLogIn(loginPage);
  const storageState = await login.storageState();
  await login.close();
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: headers, javaScriptEnabled: false, storageState });
  return { page: await context.newPage(), email };
}

function photoCards(page: Page): Locator {
  return page.locator('[data-slot="photo-card"]');
}

async function saveProduct(page: Page): Promise<void> {
  await page.locator('[data-slot="product-form"]').getByRole("button", { name: "Save product" }).last().click();
}

test("a product is edited, given a photo, reordered and deleted without JavaScript", async ({ browser, baseURL }) => {
  const product = await createTempProduct();
  createdIds.push(product.id);
  const { page } = await noJsAdmin(browser, baseURL);
  await page.goto(`/en/admin/products/${product.id}`);

  // Upload one photo: every typed field comes back.
  const newName = `${product.nameEn} no script`;
  await page.getByLabel("Name in English").fill(newName);
  await page.getByRole("textbox", { name: /^Price/ }).fill("31.25");
  await page.getByLabel("Photo file").setInputFiles({
    name: "extra.jpg",
    mimeType: "image/jpeg",
    buffer: await makePhoto({ width: 1600, height: 2000 }),
  });
  await page.getByRole("button", { name: "Upload photo" }).click();
  await expect(photoCards(page)).toHaveCount(3);
  await expect(page.getByLabel("Name in English")).toHaveValue(newName);
  await expect(page.getByRole("textbox", { name: /^Price/ })).toHaveValue("31.25");
  expect((await productBySlug(product.slug))?.version).toBe(1);

  // Order by typed positions: the new photo first; then save.
  await photoCards(page).nth(2).getByLabel("Description in English").fill("Uploaded");
  await photoCards(page).nth(2).getByLabel("Description in Arabic").fill("مرفوعة");
  await photoCards(page).nth(0).getByLabel("Position").fill("2");
  await photoCards(page).nth(1).getByLabel("Position").fill("3");
  await photoCards(page).nth(2).getByLabel("Position").fill("1");
  await saveProduct(page);
  await expect(page).toHaveURL(new RegExp(`/en/admin/products/${product.id}\\?saved=1$`));
  await expect(page.getByRole("status").filter({ hasText: "The product is saved" })).toBeVisible();
  const saved = await productBySlug(product.slug);
  expect(saved?.name_en).toBe(newName);
  expect(saved?.price_minor).toBe(3125);
  const images = await sql<{ alt_en: string }>(
    "select alt_en from product_images where product_id = $1 order by position",
    [product.id],
  );
  expect(images.map((image) => image.alt_en)).toEqual(["Uploaded", "Photo 1", "Photo 2"]);

  // Remove one with its checkbox.
  await photoCards(page).nth(2).getByLabel("Remove photo 3").check();
  await saveProduct(page);
  await expect(page.getByRole("status").filter({ hasText: "The product is saved" })).toBeVisible();
  await expect(photoCards(page)).toHaveCount(2);

  // Delete with the two-step confirmation.
  await page.getByRole("button", { name: "Delete product" }).click();
  const confirm = page.locator('[data-slot="delete-product-confirm"]');
  await expect(confirm).toContainText(`Delete ${newName}?`);
  await confirm.getByRole("button", { name: "Yes, delete it" }).click();
  await expect(page).toHaveURL(/\/en\/admin\/products\?deleted=1$/);
  expect(await productBySlug(product.slug)).toBeNull();
  await page.context().close();
});

test("an order's status changes with the two-step confirmation without JavaScript", async ({ browser, baseURL }) => {
  const { page, email } = await noJsAdmin(browser, baseURL);
  const [orderNumber] = await createOrdersFor(email, { pending: 1 });
  await page.goto(`/en/admin/orders/${orderNumber}`);
  const form = page.locator('[data-slot="order-status-form"]');
  await form.getByRole("radio", { name: "Delivered" }).check();
  await form.getByRole("button", { name: "Change status" }).click();
  const confirm = page.locator('[data-slot="order-status-confirm"]');
  await expect(confirm.getByRole("heading", { name: "Change the status?" })).toBeVisible();
  await confirm.getByRole("button", { name: "Yes, change it" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The status is now Delivered" })).toBeVisible();
  const [row] = await sql<{ status: string }>("select status from orders where order_number = $1", [orderNumber]);
  expect(row.status).toBe("DELIVERED");
  await page.context().close();
});

test("an order moves to Out for delivery without JavaScript (specs/013 US1)", async ({ browser, baseURL }) => {
  const { page, email } = await noJsAdmin(browser, baseURL);
  const [orderNumber] = await createOrdersFor(email, { pending: 1 });
  await page.goto(`/en/admin/orders/${orderNumber}`);
  const form = page.locator('[data-slot="order-status-form"]');
  await form.getByRole("radio", { name: "Out for delivery", exact: true }).check();
  await form.getByRole("button", { name: "Change status" }).click();
  const confirm = page.locator('[data-slot="order-status-confirm"]');
  await confirm.getByRole("button", { name: "Yes, change it" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The status is now Out for delivery" })).toBeVisible();
  const [row] = await sql<{ status: string }>("select status::text as status from orders where order_number = $1", [orderNumber]);
  expect(row.status).toBe("OUT_FOR_DELIVERY");
  await page.context().close();
});

test("a logged-out post to an admin form goes to the login page and changes nothing", async ({ browser, baseURL }) => {
  const product = await createTempProduct();
  createdIds.push(product.id);
  const { page } = await noJsAdmin(browser, baseURL);
  await page.goto(`/en/admin/products/${product.id}`);
  await page.getByLabel("Name in English").fill("Changed while logged out");
  await page.context().clearCookies();
  await saveProduct(page);
  await expect(page).toHaveURL(/\/en\/login\?/);
  expect(new URL(page.url()).searchParams.get("reason")).toBe("admin");
  expect((await productBySlug(product.slug))?.name_en).toBe(product.nameEn);
  await page.context().close();
});
