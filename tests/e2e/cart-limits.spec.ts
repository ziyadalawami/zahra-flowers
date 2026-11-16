import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import {
  addFromProductPage,
  cartCount,
  createTempProduct,
  deleteCarts,
  deleteTempProducts,
  guestCartId,
  insertCartLine,
  insertGuestCartsForIp,
} from "./helpers/cart";
import { expect, test } from "./helpers/users";

// specs/006-shopping-cart T026: the 50-line limit (FR-016), products that leave the store
// (FR-020) and the guest-cart creation limit (research R4). Temporary products show up in the
// shop, so this file runs in its own project after every other spec (playwright.config.ts).

const TOAST = '[data-slot="cart-toast"]';

const tempProductIds: string[] = [];
const tempCartIds: string[] = [];

async function tempProduct(): Promise<{ id: string; slug: string }> {
  const product = await createTempProduct();
  tempProductIds.push(product.id);
  return product;
}

/** Adds through the product page and returns the notice text (an added or an error notice). */
async function addAndReadNotice(page: Page, slug: string): Promise<string> {
  await addFromProductPage(page, slug, 1);
  return (await page.locator(TOAST).innerText()).trim();
}

test.afterAll(async () => {
  // Deleting the carts deletes their lines too.
  await deleteCarts(tempCartIds);
  await deleteTempProducts(tempProductIds);
});

test("a cart holds up to 50 different products (FR-016)", async ({ page }) => {
  test.setTimeout(120_000);
  const first = await tempProduct();
  await addFromProductPage(page, first.slug, 1);
  const cartId = await guestCartId(page);
  tempCartIds.push(cartId);

  for (let index = 1; index < 50; index += 1) {
    const product = await tempProduct();
    await insertCartLine(cartId, product.id, 1);
  }
  expect(await cartCount(page)).toBe(50);

  const extra = await tempProduct();
  expect(await addAndReadNotice(page, extra.slug)).toContain(
    "Your cart can hold up to 50 different products. Remove one to add another.",
  );
  expect(await cartCount(page)).toBe(50);

  // More of a product already in the cart still works.
  expect(await addAndReadNotice(page, first.slug)).toContain("added to your cart");
  expect(await cartCount(page)).toBe(51);
});

test("a product that leaves the store leaves the cart, with a notice until dismissed (FR-020)", async ({
  page,
}) => {
  const product = await tempProduct();
  await addFromProductPage(page, "sunset-tulips", 2);
  await addFromProductPage(page, product.slug, 3);
  tempCartIds.push(await guestCartId(page));
  expect(await cartCount(page)).toBe(5);

  await deleteTempProducts([product.id]);
  await page.goto("/en/cart");
  await expect(page.locator(`[data-slot="cart-line"][data-product-slug="${product.slug}"]`)).toHaveCount(0);
  await expect(page.locator('[data-slot="cart-line"]')).toHaveCount(1);
  await expect(page.locator('[data-slot="header-cart"]')).toHaveAccessibleName("Cart, 2 items");
  const notices = page.locator('[data-slot="cart-notices"]');
  await expect(notices).toContainText("A product in your cart is no longer available");

  await page.reload();
  await expect(notices).toContainText("A product in your cart is no longer available");

  await page.locator('[data-slot="cart-notices-dismiss"]').click();
  await expect(notices).toHaveCount(0);
  await page.reload();
  await expect(notices).toHaveCount(0);
  await expect(page.locator('[data-slot="cart-line"]')).toHaveCount(1);
});

test("one connection can start at most 30 guest carts an hour (research R4)", async ({ browser, baseURL }) => {
  const ip = `10.250.${randomBytes(1)[0]}.${randomBytes(1)[0]}`;
  const headers = { "X-Forwarded-For": ip };

  const existing = await browser.newContext({ baseURL, extraHTTPHeaders: headers });
  const existingPage = await existing.newPage();
  await addFromProductPage(existingPage, "sunset-tulips", 1);
  tempCartIds.push(await guestCartId(existingPage));

  tempCartIds.push(...(await insertGuestCartsForIp(ip, 29)));

  const fresh = await browser.newContext({ baseURL, extraHTTPHeaders: headers });
  const freshPage = await fresh.newPage();
  expect(await addAndReadNotice(freshPage, "sunset-tulips")).toContain(
    "Too many new carts were started from this connection. Please try again in an hour.",
  );
  expect(await cartCount(freshPage)).toBe(0);

  // A shopper who already has a cart is not affected.
  expect(await addAndReadNotice(existingPage, "flame-tulip")).toContain("added to your cart");
  expect(await cartCount(existingPage)).toBe(2);

  await fresh.close();
  await existing.close();
});
