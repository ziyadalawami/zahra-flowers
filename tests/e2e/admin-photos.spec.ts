import type { Browser, Locator, Page } from "@playwright/test";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { createTempProduct, deleteTempProducts, makePhoto, signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { waitForHydration } from "./helpers/checkout";
import { expect, randomIp, sql, test } from "./helpers/users";

// specs/010-product-extras US4 (main and hover photos), FR-020 to FR-028, research R2/R3. Runs in
// the serial `catalog-mutating` project: it changes products that the shop lists.

test.describe.configure({ mode: "serial", timeout: 120_000 });

const createdIds: string[] = [];

test.afterAll(async () => {
  await deleteTempProducts(createdIds);
});

/** Photo paths: the temp product has photos 1–2 from the first sample; photos 3–4 are added. */
const PATHS = [
  `/images/products/${PRODUCT_SEEDS[0].slug}-1.jpg`,
  `/images/products/${PRODUCT_SEEDS[0].slug}-2.jpg`,
  `/images/products/${PRODUCT_SEEDS[1].slug}-1.jpg`,
  `/images/products/${PRODUCT_SEEDS[2].slug}-1.jpg`,
];

/** A temporary product with `count` photos (alt text "Photo n"), photo 2 as the hover. */
async function tempProduct(count = 4) {
  const product = await createTempProduct();
  createdIds.push(product.id);
  for (let n = 3; n <= count; n += 1) {
    await sql(
      `insert into product_images (id, product_id, position, path, alt_en, alt_ar)
       values ($1, $2, $3, $4, $5, $6)`,
      [`${product.id}-img-${n}`, product.id, n, PATHS[n - 1], `Photo ${n}`, `صورة ${n}`],
    );
  }
  return product;
}

async function storedPhotos(productId: string) {
  return sql<{ alt_en: string; position: number; is_hover: boolean }>(
    "select alt_en, position, is_hover from product_images where product_id = $1 order by position",
    [productId],
  );
}

function cards(page: Page): Locator {
  return page.locator('[data-slot="photo-card"]');
}

async function openEdit(page: Page, id: string, locale: "en" | "ar" = "en"): Promise<void> {
  await page.goto(`/${locale}/admin/products/${id}`);
  await waitForHydration(page);
  await expect(page.locator('[data-slot="product-form"]')).toBeVisible();
  // The radios are in the server HTML; the Remove buttons appear once the photo manager runs.
  await expect(cards(page).first().locator('button[id$="-remove"]')).toBeVisible();
}

async function save(page: Page): Promise<void> {
  await page.locator('[data-slot="product-form"]').getByRole("button", { name: "Save product" }).last().click();
  await expect(page.getByRole("status").filter({ hasText: "The product is saved" })).toBeVisible();
}

function roleOf(card: Locator): Locator {
  return card.locator('[data-slot="photo-role"]');
}

async function adminWindow(browser: Browser, baseURL: string, javaScriptEnabled = true): Promise<Page> {
  const headers = { "X-Forwarded-For": randomIp() };
  const login = await browser.newContext({ baseURL, extraHTTPHeaders: headers });
  const loginPage = await login.newPage();
  await signUpAdminAndLogIn(loginPage);
  if (javaScriptEnabled) return loginPage;
  const storageState = await login.storageState();
  await login.close();
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: headers, javaScriptEnabled, storageState });
  return context.newPage();
}

test("the main photo moves to the front, the hover is chosen, and the shop follows (US4-2, US4-3)", async ({
  page,
}) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id);
  await expect(roleOf(cards(page).nth(0))).toHaveText("Main photo");
  await expect(roleOf(cards(page).nth(1))).toHaveText("Hover photo");

  // Photo 3 becomes the main: its card moves to the front and keeps focus on its radio.
  const mainRadio = cards(page).nth(2).getByRole("radio", { name: "Use photo 3 as the main photo" });
  // `click`, not `check`: the card moves to the front at once and is renumbered.
  await mainRadio.click();
  await expect(cards(page).nth(0).getByLabel("Description in English")).toHaveValue("Photo 3");
  await expect(cards(page).nth(0).getByRole("radio", { name: "Use photo 1 as the main photo" })).toBeFocused();
  await expect(roleOf(cards(page).nth(0))).toHaveText("Main photo");

  // Photo 4 (still last) becomes the hover.
  await cards(page).nth(3).getByRole("radio", { name: "Use photo 4 as the hover photo" }).check();
  await expect(roleOf(cards(page).nth(3))).toHaveText("Hover photo");
  await save(page);
  expect(await storedPhotos(product.id)).toEqual([
    { alt_en: "Photo 3", position: 1, is_hover: false },
    { alt_en: "Photo 1", position: 2, is_hover: false },
    { alt_en: "Photo 2", position: 3, is_hover: false },
    { alt_en: "Photo 4", position: 4, is_hover: true },
  ]);

  // The shop card shows the main and opens the hover; the gallery starts with the main.
  await page.goto(`/en/shop?q=${encodeURIComponent(product.nameEn)}`);
  const card = page.locator(`[data-product-slug="${product.slug}"]`);
  await expect(card.locator('[data-slot="product-card-main-photo"]')).toHaveAttribute("alt", "Photo 3");
  await expect(card.locator('[data-slot="product-card-hover-photo"]')).toHaveAttribute(
    "src",
    new RegExp(encodeURIComponent(PATHS[3]).replace(/[.]/g, "\\.")),
  );
  await page.goto(`/en/products/${product.slug}`);
  await expect(page.locator('[data-slot="product-gallery-photo"]').first()).toHaveAttribute("alt", "Photo 3");
});

test("the hover moves to the next photo when it becomes the main or is removed (US4-4–US4-6, FR-024)", async ({
  page,
}) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id);
  const status = page.locator('[data-slot="photo-status"]');

  // The hover (photo 2) becomes the main: the hover badge moves to the photo after it.
  // `click`, not `check`: the card moves to the front at once and is renumbered.
  await cards(page).nth(1).getByRole("radio", { name: "Use photo 2 as the main photo" }).click();
  await expect(cards(page).nth(0).getByLabel("Description in English")).toHaveValue("Photo 2");
  await expect(roleOf(cards(page).nth(1))).toHaveText("Hover photo");
  await expect(cards(page).nth(1).getByLabel("Description in English")).toHaveValue("Photo 1");
  await expect(status).toHaveText("Photo 2 is now the hover photo.");
  // The main photo can't also be the hover.
  await expect(cards(page).nth(0).getByRole("radio", { name: "Use photo 1 as the hover photo" })).toBeDisabled();

  // Remove the hover: the badge moves again.
  await cards(page).nth(1).getByRole("button", { name: "Remove photo 2" }).click();
  await expect(cards(page)).toHaveCount(3);
  await expect(roleOf(cards(page).nth(1))).toHaveText("Hover photo");
  await expect(cards(page).nth(1).getByLabel("Description in English")).toHaveValue("Photo 3");
  await save(page);
  expect(await storedPhotos(product.id)).toEqual([
    { alt_en: "Photo 2", position: 1, is_hover: false },
    { alt_en: "Photo 3", position: 2, is_hover: true },
    { alt_en: "Photo 4", position: 3, is_hover: false },
  ]);
});

test("choosing more files than fit adds up to the limit and says how many were left out (US4-1, FR-025)", async ({
  page,
}) => {
  const product = await tempProduct(2);
  await signUpAdminAndLogIn(page);
  await openEdit(page, product.id);
  const buffer = await makePhoto({ width: 1600, height: 2000 });
  const files = Array.from({ length: 10 }, (_, n) => ({ name: `bulk-${n + 1}.jpg`, mimeType: "image/jpeg", buffer }));
  await page.locator('[data-slot="photo-add"]').setInputFiles(files);
  await expect(page.locator('[data-slot="photo-uploads"]')).toContainText("4 photos were not added: a product can have at most 8.");
  await expect(cards(page)).toHaveCount(8, { timeout: 60_000 });
});

test("without JavaScript the main and hover radios work, with the same fallback (FR-023, FR-026)", async ({
  browser,
  baseURL,
}) => {
  const product = await tempProduct(3);
  const page = await adminWindow(browser, baseURL ?? "", false);
  await page.goto(`/en/admin/products/${product.id}`);
  await expect(page.getByRole("group", { name: "Main and hover photos" }).first()).toBeVisible();
  // Main and hover on the same photo: photo 2 becomes main, the photo after it (photo 1) the hover.
  await cards(page).nth(1).getByRole("radio", { name: "Use photo 2 as the main photo" }).check();
  await cards(page).nth(1).getByRole("radio", { name: "Use photo 2 as the hover photo" }).check();
  await save(page);
  expect(await storedPhotos(product.id)).toEqual([
    { alt_en: "Photo 2", position: 1, is_hover: false },
    { alt_en: "Photo 1", position: 2, is_hover: true },
    { alt_en: "Photo 3", position: 3, is_hover: false },
  ]);
  await page.context().close();
});

test("a product untouched since the migration keeps photo 2 as the hover (FR-027)", async ({ page }) => {
  const product = await tempProduct(3);
  await page.goto(`/en/shop?q=${encodeURIComponent(product.nameEn)}`);
  const card = page.locator(`[data-product-slug="${product.slug}"]`);
  await expect(card.locator('[data-slot="product-card-hover-photo"]')).toHaveAttribute(
    "src",
    new RegExp(encodeURIComponent(PATHS[1]).replace(/[.]/g, "\\.")),
  );
});

test("a stale save keeps the first admin's hover (FR-028)", async ({ page, browser, baseURL }) => {
  const product = await tempProduct();
  await signUpAdminAndLogIn(page);
  const second = await adminWindow(browser, baseURL ?? "");
  await openEdit(page, product.id);
  await openEdit(second, product.id);
  await cards(page).nth(2).getByRole("radio", { name: "Use photo 3 as the hover photo" }).check();
  await save(page);

  await cards(second).nth(3).getByRole("radio", { name: "Use photo 4 as the hover photo" }).check();
  await second.locator('[data-slot="product-form"]').getByRole("button", { name: "Save product" }).last().click();
  await expect(second.getByRole("alert").filter({ hasText: "Someone else saved this product" })).toBeVisible();
  const hover = (await storedPhotos(product.id)).filter((photo) => photo.is_hover).map((photo) => photo.alt_en);
  expect(hover).toEqual(["Photo 3"]);
  await second.context().close();
});

for (const locale of ["en", "ar"] as const) {
  test(`the photo roles have no serious accessibility issues (${locale})`, async ({ page }) => {
    const product = await tempProduct(3);
    await signUpAdminAndLogIn(page);
    await openEdit(page, product.id, locale);
    await expectNoSeriousA11yIssues(page);
  });
}
