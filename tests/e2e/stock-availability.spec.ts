import type { Browser, Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts, signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { cartCount, setStock } from "./helpers/cart";
import { refreshCatalogCache } from "./helpers/listing";
import { expect, randomIp, sql, test } from "./helpers/users";

// specs/011-product-inventory US2 (FR-007–FR-009, tasks T019): a sold-out product shows a label
// everywhere it is listed and can't be added to the cart, and it stays in the listings. Runs in the
// serial `catalog-mutating` project; it changes only the product it creates.

test.describe.configure({ mode: "serial", timeout: 180_000 });

let product: { id: string; slug: string; nameEn: string; nameAr: string };
let admin: Page;

test.beforeAll(async ({ browser, baseURL }) => {
  product = await createTempProduct();
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  admin = await context.newPage();
  await signUpAdminAndLogIn(admin);
});

test.afterAll(async () => {
  await deleteTempProducts([product.id]);
  await admin.context().close();
});

function card(page: Page) {
  return page.locator(`[data-slot="product-card"][data-product-slug="${product.slug}"]`);
}

async function stockTo(stock: number): Promise<void> {
  await setStock(product.id, stock);
  await refreshCatalogCache(admin);
}

/** The temp product's place in the cheapest-first search results, and how many results there are. */
async function placeInSearch(page: Page): Promise<{ index: number; count: number }> {
  await page.goto(`/en/shop?q=${encodeURIComponent("Temp")}&sort=price-asc`);
  const slugs = await page.locator('[data-slot="product-card"]').evaluateAll((cards) =>
    cards.map((element) => element.getAttribute("data-product-slug")),
  );
  return { index: slugs.indexOf(product.slug), count: slugs.length };
}

async function noJsShopper(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  return context.newPage();
}

test("a sold-out product keeps its place in listings and shows the label everywhere (US2-1, US2-3, FR-008)", async ({
  page,
}) => {
  await stockTo(20);
  const before = await placeInSearch(page);
  expect(before.index).toBeGreaterThanOrEqual(0);

  await stockTo(0);
  expect(await placeInSearch(page)).toEqual(before);

  const [{ category_slug: categorySlug }] = await sql<{ category_slug: string }>(
    "select c.slug as category_slug from products p join categories c on c.id = p.category_id where p.id = $1",
    [product.id],
  );
  for (const path of [
    "/en/shop?sort=price-asc&q=Temp",
    `/en/shop/${categorySlug}?q=Temp&sort=price-asc`,
    `/en/shop?q=${encodeURIComponent(product.nameEn)}`,
  ]) {
    await page.goto(path);
    await expect(card(page).locator('[data-slot="stock-badge"]')).toHaveText("Out of stock");
    await expect(card(page).locator('[data-slot="product-card-link"]')).toContainText(", out of stock");
    const button = card(page).locator('[data-slot="add-to-cart-button"]');
    await expect(button).toHaveText("Out of stock");
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("aria-disabled", "true");
  }

  await page.goto(`/ar/shop?q=${encodeURIComponent(product.nameAr)}`);
  await expect(card(page).locator('[data-slot="stock-badge"]')).toHaveText("نفد من المخزون");
  await expectNoSeriousA11yIssues(page);

  // The product page: label next to the price, no quantity control, the button disabled.
  await page.goto(`/en/products/${product.slug}`);
  await expect(page.locator('main [data-slot="stock-badge"]')).toHaveText("Out of stock");
  await expect(page.locator('[data-slot="add-to-cart"] [data-slot="quantity-input"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="add-to-cart-button"]')).toBeDisabled();
  await expectNoSeriousA11yIssues(page);
  await page.goto(`/ar/products/${product.slug}`);
  await expect(page.locator('main [data-slot="stock-badge"]')).toHaveText("نفد من المخزون");
  await expectNoSeriousA11yIssues(page);
});

test("an add posted after the product sold out is refused, without JavaScript too (US2-2, FR-007)", async ({
  browser,
  baseURL,
}) => {
  await stockTo(20);
  const shopper = await noJsShopper(browser, baseURL);
  await shopper.goto(`/en/shop?q=${encodeURIComponent(product.nameEn)}`);
  await expect(card(shopper).locator('[data-slot="add-to-cart-button"]')).toBeEnabled();

  // It sells out while the page is open.
  await setStock(product.id, 0);
  await card(shopper).locator('[data-slot="add-to-cart-button"]').click();
  await expect(shopper.locator('[data-slot="add-to-cart-status"]')).toHaveText(
    "This product is out of stock, so it can't be added right now.",
  );
  expect(await cartCount(shopper)).toBe(0);
  await shopper.context().close();
});

test("restocking makes the product addable again (US2-4)", async ({ page }) => {
  await stockTo(0);
  await page.goto(`/en/products/${product.slug}`);
  await expect(page.locator('[data-slot="add-to-cart-button"]')).toBeDisabled();

  await stockTo(5);
  await page.goto(`/en/products/${product.slug}`);
  await expect(page.locator('main [data-slot="stock-badge"]')).toHaveCount(0);
  await page.locator('[data-slot="cart-toasts"]').waitFor({ state: "attached" });
  await page.locator('[data-slot="add-to-cart-button"]').click();
  await expect(page.locator('[data-slot="cart-toast"]')).toContainText("added to your cart");
  expect(await cartCount(page)).toBe(1);
});
