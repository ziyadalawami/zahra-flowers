import type { Browser, Locator, Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts, makePhoto, productBySlug, signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { addFromProductPage, formatPrice } from "./helpers/cart";
import { continueToReview, customerWithCart, fillCheckoutDetails, placeOrder, waitForHydration } from "./helpers/checkout";
import { expect, randomIp, sql, test } from "./helpers/users";

// specs/008-admin-panel US3 (edit), US4 (add) and US5 (delete): FR-007–FR-015, SC-003–SC-006.
// Runs in the serial `catalog-mutating` project; it changes only products it creates itself.

test.describe.configure({ mode: "serial", timeout: 180_000 });

const createdIds: string[] = [];

test.afterAll(async () => {
  const added = await sql<{ id: string }>("select id from products where slug like 'e2e-added-%'");
  await deleteTempProducts([...createdIds, ...added.map((row) => row.id)]);
  await sql("delete from photo_files where id not in (select file_id from product_images where file_id is not null)");
});

async function tempProduct() {
  const product = await createTempProduct();
  createdIds.push(product.id);
  return product;
}

function photoCard(page: Page, index: number): Locator {
  return page.locator('[data-slot="photo-card"]').nth(index);
}

function form(page: Page): Locator {
  return page.locator('[data-slot="product-form"]');
}

async function openEdit(page: Page, id: string, locale: "en" | "ar" = "en"): Promise<void> {
  await page.goto(`/${locale}/admin/products/${id}`);
  await waitForHydration(page);
  await expect(form(page)).toBeVisible();
}

async function save(page: Page): Promise<void> {
  await form(page).getByRole("button", { name: /^(Save product|Add product)$/ }).click();
}

async function addPhotos(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]): Promise<void> {
  const before = await page.locator('[data-slot="photo-card"]').count();
  await page.locator('[data-slot="photo-add"]').setInputFiles(files);
  await expect(page.locator('[data-slot="photo-card"]')).toHaveCount(before + files.length, { timeout: 30_000 });
}

async function jpeg(name: string, width = 1600, height = 2000) {
  return { name, mimeType: "image/jpeg", buffer: await makePhoto({ width, height }) };
}

async function adminWindow(browser: Browser, baseURL: string): Promise<Page> {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  await signUpAdminAndLogIn(page, "Second Admin");
  return page;
}

test("the list shows products, and name search and the category filter narrow it (US3-1)", async ({ page }) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin/products");
  await expectNoSeriousA11yIssues(page);
  const row = page.locator(`table [data-slot="admin-product-row"][data-product-slug="${product.slug}"]`);
  await expect(row).toContainText(product.nameEn);
  await expect(row).toContainText(formatPrice(2500));
  await expect(row).toContainText("Not featured");
  await expect(row.getByRole("img")).toBeVisible();

  const filters = page.locator('[data-slot="product-list-filters"]');
  await filters.getByLabel("Product name").fill(product.nameAr);
  await filters.getByRole("button", { name: "Search" }).click();
  await expect(page.locator('table [data-slot="admin-product-row"]')).toHaveCount(1);

  await page.goto(`/en/admin/products?q=${encodeURIComponent(product.nameEn.toUpperCase())}`);
  await expect(page.locator('table [data-slot="admin-product-row"]')).toHaveCount(1);
  await page.goto("/en/admin/products?category=plants");
  await expect(row).toHaveCount(0);

  await page.goto("/ar/admin/products");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSeriousA11yIssues(page);
});

test("an edit shows on the storefront and in carts, while past orders keep their price (US3-2–US3-5, SC-006)", async ({
  page,
  browser,
  baseURL,
}) => {
  const product = await tempProduct();
  // A customer orders it before the edit, and a guest has it in the cart.
  await customerWithCart(page, [[product.slug, 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  const orderNumber = await placeOrder(page);
  const guest = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const guestPage = await guest.newPage();
  await addFromProductPage(guestPage, product.slug, 1);

  const admin = await adminWindow(browser, baseURL ?? "");
  await openEdit(admin, product.id);
  await expectNoSeriousA11yIssues(admin);
  const newName = `${product.nameAr} معدل`;
  await admin.getByLabel("Name in Arabic").fill(newName);
  await admin.getByRole("textbox", { name: /^Price/ }).fill("٤٥٫٥٠");
  await admin.getByRole("checkbox", { name: "New home" }).check();
  // Replace the second photo with an upload.
  await admin.getByRole("button", { name: "Remove photo 2" }).click();
  await addPhotos(admin, [await jpeg("detail.jpg")]);
  await photoCard(admin, 1).getByLabel("Description in English").fill("A close view");
  await photoCard(admin, 1).getByLabel("Description in Arabic").fill("منظر قريب");
  await save(admin);
  await expect(admin).toHaveURL(new RegExp(`/en/admin/products/${product.id}\\?saved=1$`));
  await expect(admin.getByRole("status").filter({ hasText: "The product is saved" })).toBeVisible();
  const saved = await productBySlug(product.slug);
  expect(saved?.price_minor).toBe(4550);
  expect(saved?.name_ar).toBe(newName);
  expect(saved?.version).toBe(2);

  // Saving again straight away works: the reloaded form has the new ids and version.
  await waitForHydration(admin);
  await save(admin);
  await expect.poll(async () => (await productBySlug(product.slug))?.version, { timeout: 20_000 }).toBe(3);
  await expect(admin.getByRole("status").filter({ hasText: "The product is saved" })).toBeVisible();

  // The storefront shows it on the next visit, in Arabic too.
  await guestPage.goto(`/ar/products/${product.slug}`);
  await expect(guestPage.getByRole("heading", { level: 1 })).toHaveText(newName);
  await expect(guestPage.locator("main")).toContainText(formatPrice(4550, "ar"));
  await guestPage.goto(`/ar/occasions/new-home`);
  await expect(guestPage.locator("main")).toContainText(newName);
  await guestPage.goto(`/en/shop?q=${encodeURIComponent(product.nameEn)}`);
  await expect(guestPage.locator("main")).toContainText(formatPrice(4550));
  // The cart uses the new price (US3-5).
  await guestPage.goto("/en/cart");
  await expect(guestPage.locator("main")).toContainText(formatPrice(4550));
  // The order placed before keeps the old one (SC-006).
  await page.goto(`/en/orders/${orderNumber}`);
  await expect(page.locator('[data-slot="order-total"]')).toContainText(formatPrice(2500));
  await guest.close();
  await admin.context().close();
});

test("uploads no product uses are swept after 24 hours (spec Edge Cases)", async ({ page }) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id);
  await addPhotos(page, [await jpeg("first.jpg")]);
  const [old] = await sql<{ id: string }>("select id from photo_files order by created_at desc limit 1");
  await sql("update photo_files set created_at = now() - interval '25 hours' where id = $1", [old.id]);
  await addPhotos(page, [await jpeg("second.jpg")]);
  expect(await sql("select id from photo_files where id = $1", [old.id])).toHaveLength(0);
});

test("invalid input shows each field error, moves focus and keeps the values (FR-009)", async ({ page }) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id);
  await page.getByLabel("Name in Arabic").fill("  ");
  await page.getByRole("textbox", { name: /^Price/ }).fill("0");
  await page.getByLabel("Name in English").fill(`${product.nameEn} changed`);
  await page.getByLabel("Care tip 2 in Arabic").fill("");
  await page.getByLabel("Care tip 3 in English").fill("A third tip");
  await page.getByRole("textbox", { name: "From", exact: true }).fill("7");
  await page.getByRole("textbox", { name: "To", exact: true }).fill("3");
  await save(page);

  await expect(page.getByLabel("Name in Arabic")).toBeFocused();
  await expect(form(page)).toContainText("Fill in this field.");
  await expect(form(page)).toContainText("The price must be more than zero.");
  await expect(form(page)).toContainText("Give the same number of care tips in English and Arabic.");
  await expect(form(page)).toContainText('"To" must be at least "From".');
  await expect(page.getByLabel("Name in English")).toHaveValue(`${product.nameEn} changed`);
  await expect(page.getByLabel("Care tip 3 in English")).toHaveValue("A third tip");
  expect((await productBySlug(product.slug))?.version).toBe(1);

  await page.getByLabel("Name in English").fill("Christmas Roses");
  await save(page);
  await expect(form(page)).toContainText("This text names an occasion the store doesn't feature");
});

test("a save based on an old page is refused as stale (FR-013)", async ({ page, browser, baseURL }) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  const second = await adminWindow(browser, baseURL ?? "");
  await openEdit(page, product.id);
  await openEdit(second, product.id);
  await page.getByLabel("Name in English").fill(`${product.nameEn} first`);
  await save(page);
  await expect(page.getByRole("status").filter({ hasText: "The product is saved" })).toBeVisible();

  await second.getByLabel("Name in English").fill(`${product.nameEn} second`);
  await save(second);
  await expect(second.getByRole("alert").filter({ hasText: "Someone else saved this product" })).toBeVisible();
  await expect(second.getByLabel("Name in English")).toHaveValue(`${product.nameEn} second`);
  expect((await productBySlug(product.slug))?.name_en).toBe(`${product.nameEn} first`);
  await second.context().close();
});

test("wrong photo files are refused with the type and size rules (FR-010)", async ({ page }) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id);
  const big = Buffer.alloc(12 * 1024 * 1024, 1);
  await page.locator('[data-slot="photo-add"]').setInputFiles([
    { name: "huge.jpg", mimeType: "image/jpeg", buffer: big },
    { name: "moving.gif", mimeType: "image/gif", buffer: await makePhoto({ width: 1600, height: 2000, format: "gif" }) },
    { name: "small.png", mimeType: "image/png", buffer: await makePhoto({ width: 700, height: 900, format: "png" }) },
  ]);
  const uploads = page.locator('[data-slot="photo-uploads"]');
  await expect(uploads).toContainText("huge.jpg is larger than 10 MB");
  await expect(uploads).toContainText("moving.gif: use a JPEG, PNG or WebP photo");
  await expect(uploads).toContainText("small.png is smaller than 800 × 1000 pixels");
  await expect(page.locator('[data-slot="photo-card"]')).toHaveCount(2);
});

test("photos can be moved and removed with the keyboard (FR-026)", async ({ page }) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id);
  await expect(photoCard(page, 0).getByLabel("Description in English")).toHaveValue("Photo 1");
  await page.getByRole("button", { name: "Move photo 2 up" }).focus();
  await page.keyboard.press("Enter");
  await expect(photoCard(page, 0).getByLabel("Description in English")).toHaveValue("Photo 2");
  await expect(page.getByRole("button", { name: "Move photo 1 down" })).toBeFocused();
  await addPhotos(page, [await jpeg("third.jpg")]);
  await page.getByRole("button", { name: "Remove photo 3" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-slot="photo-card"]')).toHaveCount(2);
  await save(page);
  await expect(page.getByRole("status").filter({ hasText: "The product is saved" })).toBeVisible();
  const images = await sql<{ alt_en: string }>(
    "select alt_en from product_images where product_id = $1 order by position",
    [product.id],
  );
  expect(images.map((image) => image.alt_en)).toEqual(["Photo 2", "Photo 1"]);
});

test("an admin adds a product with uploaded photos; it is last in the shop and can be ordered (US4, SC-004)", async ({
  page,
  browser,
  baseURL,
}) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin/products");
  await page.getByRole("link", { name: "Add product" }).click();
  await expect(page).toHaveURL(/\/en\/admin\/products\/new$/);
  await waitForHydration(page);
  await expectNoSeriousA11yIssues(page);

  const suffix = Date.now();
  const nameEn = `E2E Added ${suffix}`;
  await page.getByLabel("Name in English").fill(nameEn);
  await expect(page.getByRole("textbox", { name: "Web address", exact: true })).toHaveValue(`e2e-added-${suffix}`);
  await page.getByLabel("Name in Arabic").fill(`منتج مضاف ${suffix}`);
  await page.getByRole("textbox", { name: "Description in English", exact: true }).first().fill("A new bouquet.");
  await page.getByRole("textbox", { name: "Description in Arabic", exact: true }).first().fill("باقة جديدة.");
  await page.getByRole("textbox", { name: /^Price/ }).fill("39.90");
  // A new product needs a starting stock (specs/011-product-inventory FR-002, tasks T017).
  await page.getByRole("textbox", { name: "Stock", exact: true }).fill("12");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption({ label: "Bouquets" });
  await page.getByRole("checkbox", { name: "Thank you" }).check();
  await page.getByRole("checkbox", { name: "Pink" }).check();
  await page.getByRole("radio", { name: "Light" }).check();
  await page.getByLabel("Meaning in English").fill("Gratitude");
  await page.getByLabel("Meaning in Arabic").fill("الامتنان");
  await page.getByLabel("Care tip 1 in English").fill("Trim the stems");
  await page.getByLabel("Care tip 1 in Arabic").fill("قص السيقان");
  await page.getByRole("textbox", { name: "From", exact: true }).fill("5");
  await page.getByRole("textbox", { name: "To", exact: true }).fill("7");

  // Saving with fewer than two photos is refused.
  await save(page);
  await expect(form(page)).toContainText("A product needs 2–8 photos.");

  await addPhotos(page, [
    await jpeg("square.jpg", 1200, 1200),
    { name: "wide.png", mimeType: "image/png", buffer: await makePhoto({ width: 1250, height: 1000, format: "png" }) },
    { name: "tall.webp", mimeType: "image/webp", buffer: await makePhoto({ width: 1600, height: 2000, format: "webp" }) },
  ]);
  const previews = page.locator('[data-slot="photo-card"] img');
  for (const preview of await previews.all()) {
    const ratio = await preview.evaluate((image: HTMLImageElement) => image.naturalWidth / image.naturalHeight);
    expect(ratio).toBeCloseTo(0.8, 2);
  }
  await page.getByRole("button", { name: "Move photo 3 up" }).click();
  await page.getByRole("button", { name: "Move photo 2 up" }).click();
  for (let index = 0; index < 3; index += 1) {
    await photoCard(page, index).getByLabel("Description in English").fill(`New photo ${index + 1}`);
    await photoCard(page, index).getByLabel("Description in Arabic").fill(`صورة جديدة ${index + 1}`);
  }
  await save(page);
  await expect(page).toHaveURL(/\/en\/admin\/products\/[a-z0-9]+\?saved=1&created=1$/);
  await expect(page.getByRole("status").filter({ hasText: "The product is added" })).toBeVisible();
  const slug = `e2e-added-${suffix}`;
  const created = await productBySlug(slug);
  expect(created?.price_minor).toBe(3990);
  expect(created?.stock).toBe(12);
  const [{ max }] = await sql<{ max: number }>("select max(position) as max from products");
  const [{ position }] = await sql<{ position: number }>("select position from products where slug = $1", [slug]);
  expect(position).toBe(max);
  const images = await sql<{ path: string }>(
    "select path from product_images where product_id = $1 order by position",
    [created?.id],
  );
  expect(images).toHaveLength(3);
  expect(images.every((image) => image.path.startsWith("/media/products/"))).toBe(true);
  const photo = await page.request.get(images[0].path);
  expect(photo.headers()["content-type"]).toBe("image/jpeg");

  // On the storefront: last in the shop, on the occasion page, in search, and orderable.
  const customer = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const shopper = await customer.newPage();
  await shopper.goto("/en/shop");
  await expect(shopper.locator("main article").last()).toContainText(nameEn);
  await shopper.goto("/ar/occasions/thank-you");
  await expect(shopper.locator("main")).toContainText(`منتج مضاف ${suffix}`);
  await shopper.goto(`/en/shop?q=${encodeURIComponent(nameEn)}`);
  await expect(shopper.locator("main article")).toHaveCount(1);
  await customerWithCart(shopper, [[slug, 1]]);
  await shopper.goto("/en/checkout");
  await fillCheckoutDetails(shopper);
  await continueToReview(shopper);
  await placeOrder(shopper);
  await customer.close();

  // Another product can't take the same address; the form is kept.
  const other = await tempProduct();
  await openEdit(page, other.id);
  await page.getByRole("textbox", { name: "Web address", exact: true }).fill(slug);
  await save(page);
  await expect(form(page)).toContainText("Another product already uses this web address.");
  await expect(page.getByRole("textbox", { name: "Web address", exact: true })).toHaveValue(slug);
  expect(await productBySlug(other.slug)).not.toBeNull();

  await page.goto("/ar/admin/products/new");
  await expectNoSeriousA11yIssues(page);
});

test("an admin deletes a product; carts show a notice and orders keep the line (US5, SC-006)", async ({
  page,
  browser,
  baseURL,
}) => {
  const product = await tempProduct();
  await customerWithCart(page, [[product.slug, 2]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  const orderNumber = await placeOrder(page);
  const guest = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const guestPage = await guest.newPage();
  await addFromProductPage(guestPage, product.slug, 1);

  const admin = await adminWindow(browser, baseURL ?? "");
  const stalePage = await admin.context().newPage();
  await openEdit(admin, product.id);
  await openEdit(stalePage, product.id);

  // Cancel changes nothing.
  await admin.getByRole("button", { name: "Delete product" }).click();
  const confirm = admin.locator('[data-slot="delete-product-confirm"]');
  await expect(confirm.getByRole("heading", { name: "Delete the product?" })).toBeFocused();
  await expect(confirm).toContainText(`Delete ${product.nameEn}? This can't be undone.`);
  await confirm.getByRole("link", { name: "Cancel" }).click();
  await expect(admin.locator('[data-slot="delete-product"]')).toBeVisible();
  expect(await productBySlug(product.slug)).not.toBeNull();

  // Keyboard only: review, then confirm.
  await admin.getByRole("button", { name: "Delete product" }).focus();
  await admin.keyboard.press("Enter");
  await expect(admin.getByRole("heading", { name: "Delete the product?" })).toBeFocused();
  await admin.keyboard.press("Tab");
  await expect(admin.getByRole("button", { name: "Yes, delete it" })).toBeFocused();
  await admin.keyboard.press("Enter");
  await expect(admin).toHaveURL(/\/en\/admin\/products\?deleted=1$/);
  await expect(admin.getByRole("status").filter({ hasText: "The product is deleted" })).toBeVisible();
  expect(await productBySlug(product.slug)).toBeNull();

  // The page opened before: saving or deleting says it is gone and writes nothing.
  await stalePage.bringToFront();
  await save(stalePage);
  await expect(stalePage.getByRole("alert").filter({ hasText: "This product was deleted while you were editing it" })).toBeVisible();
  expect(await productBySlug(product.slug)).toBeNull();
  await stalePage.getByRole("button", { name: "Delete product" }).click();
  await expect(stalePage.locator('[data-slot="delete-product"]')).toContainText("This product was deleted");

  // Storefront.
  const response = await guestPage.goto(`/en/products/${product.slug}`);
  expect(response?.status()).toBe(404);
  await guestPage.goto(`/en/shop?q=${encodeURIComponent(product.nameEn)}`);
  await expect(guestPage.locator("main article")).toHaveCount(0);
  await guestPage.goto("/en/cart");
  await expect(guestPage.locator('[data-slot="cart-notices"]').first()).toBeVisible();

  // The order still lists the line with its copied name, quantity and price.
  await page.goto(`/en/orders/${orderNumber}`);
  await expect(page.locator('[data-slot="order-line"]')).toContainText(product.nameEn);
  await expect(page.locator('[data-slot="order-line"]')).toContainText("Quantity: 2");
  await admin.goto(`/en/admin/orders/${orderNumber}`);
  await expect(admin.locator('[data-slot="order-line"]')).toContainText(product.nameEn);
  await guest.close();
  await admin.context().close();
});
