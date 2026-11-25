import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { createTempProduct, deleteTempProducts } from "./helpers/admin";
import { addFromProductPage, cartCount, setStock } from "./helpers/cart";
import { expect, logIn, signUpAndVerify, sql, test } from "./helpers/users";
import { TOAST, insertSaved, insertSavedByIds, pageHeart, savedSlugs, waitForHearts } from "./helpers/wishlist";

// specs/016-wishlist T031: sold-out products (US1 scenario 7, FR-014), a cart that can't take the
// product (FR-013), deleted products (FR-020) and the 100-product limit (FR-019). Temporary
// products show up in the shop, so this file runs in the serial `catalog-mutating` project.

test.describe.configure({ mode: "serial", timeout: 180_000 });

const tempProductIds: string[] = [];

async function tempProduct() {
  const product = await createTempProduct();
  tempProductIds.push(product.id);
  return product;
}

/** `count` bare temporary products in one statement, for filling a wishlist. */
async function tempProducts(count: number): Promise<string[]> {
  const prefix = `e2ewl${Date.now()}${randomBytes(3).toString("hex")}`;
  const [category] = await sql<{ id: string }>("select id from categories order by position limit 1");
  const rows = await sql<{ id: string }>(
    `insert into products (id, slug, category_id, position, name_en, name_ar, description_en, description_ar,
       price_minor, scent_level, meaning_en, meaning_ar, care_tips_en, care_tips_ar, lifespan_min, lifespan_max,
       lifespan_unit, colors, featured, stock, updated_at)
     select $1 || n, $2 || n, $3, $4 + n, 'Filler ' || n, 'حشو ' || n, 'Temporary.', 'مؤقت.', 1000,
       'NONE'::"ScentLevel", 'Test', 'اختبار', array['Water'], array['ماء'], 1, 1, 'WEEK'::"LifespanUnit",
       array['PINK']::"ProductColor"[], false, 5, now()
       from generate_series(1, $5::int) as n
     returning id`,
    [prefix, `e2e-wl-${prefix}-`, category.id, 2_000_000_000 - Math.floor(Math.random() * 1_000_000) * 200, count],
  );
  await sql(
    `insert into product_images (id, product_id, position, path, alt_en, alt_ar)
     select id || '-img', id, 1, $2, 'Temporary', 'مؤقت' from products where id = any($1)`,
    [rows.map((row) => row.id), `/images/products/${PRODUCT_SEEDS[0].slug}-1.jpg`],
  );
  const ids = rows.map((row) => row.id);
  tempProductIds.push(...ids);
  return ids;
}

function row(page: Page, slug: string) {
  return page.locator(`[data-slot="wishlist-item"][data-product-slug="${slug}"]`);
}

test.afterAll(async () => {
  await deleteTempProducts(tempProductIds);
});

test("a sold-out product can be saved, stays listed and can't be moved", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const product = await tempProduct();
  await setStock(product.id, 0);

  // US1 scenario 7: saving works for sold-out products.
  await page.goto(`/en/products/${product.slug}`);
  await waitForHearts(page);
  await pageHeart(page).click();
  await expect(pageHeart(page)).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => savedSlugs(account.email)).toEqual([product.slug]);

  // FR-014: listed with "Out of stock", and "Move to cart" is unavailable.
  await page.goto("/en/wishlist");
  await expect(row(page, product.slug)).toContainText("Out of stock");
  await expect(row(page, product.slug).locator('[data-slot="wishlist-move-button"]')).toBeDisabled();

  // Back in stock: the button returns.
  await setStock(product.id, 3);
  await page.reload();
  await expect(row(page, product.slug).locator('[data-slot="wishlist-move-button"]')).toBeEnabled();
});

test("a product already at the cart limit is refused and kept in both places", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const product = await tempProduct();
  await addFromProductPage(page, product.slug, 10);
  await insertSaved(account.email, [product.slug]);

  await page.goto("/en/wishlist");
  await waitForHearts(page);
  expect(await cartCount(page)).toBe(10);
  await row(page, product.slug).locator('[data-slot="wishlist-move-button"]').click();

  await expect(page.locator(TOAST)).toContainText("Your cart already has the most of this product you can add");
  await expect(row(page, product.slug)).toBeVisible();
  expect(await cartCount(page)).toBe(10);
  await expect.poll(() => savedSlugs(account.email)).toEqual([product.slug]);
});

test("a deleted product disappears from the wishlist and its count", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const product = await tempProduct();
  await insertSaved(account.email, [product.slug, "blush-rose-posy"]);

  await page.goto("/en/wishlist");
  await expect(page.locator('[data-slot="wishlist-item"]')).toHaveCount(2);
  await deleteTempProducts([product.id]);
  await page.reload();
  await expect(page.locator('[data-slot="wishlist-item"]')).toHaveCount(1);
  await expect(page.locator('[data-slot="wishlist-count"]')).toHaveText("1 product saved");
  await expect.poll(() => savedSlugs(account.email)).toEqual(["blush-rose-posy"]);
});

test("a full wishlist refuses a new product but keeps confirming saved ones", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const fillers = await tempProducts(99);
  await insertSavedByIds(account.email, fillers);
  await insertSaved(account.email, ["blush-rose-posy"]);
  expect((await savedSlugs(account.email)).length).toBe(100);

  await page.goto("/en/products/tulip-carnival");
  await waitForHearts(page);
  await pageHeart(page).click();
  await expect(page.locator(TOAST)).toContainText("Your wishlist is full (100 products).");
  await expect(page.locator(TOAST).getByRole("link", { name: "View wishlist" })).toBeVisible();
  await expect(pageHeart(page)).toHaveAttribute("aria-pressed", "false");

  // An already saved product is never refused (spec edge cases): its heart stays filled.
  await page.goto("/en/products/blush-rose-posy");
  await waitForHearts(page);
  await expect(pageHeart(page)).toHaveAttribute("aria-pressed", "true");
  expect((await savedSlugs(account.email)).length).toBe(100);
});
