import type { Browser, Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { addFromProductPage, cartCount, setStock } from "./helpers/cart";
import { waitForHydration } from "./helpers/checkout";
import { expect, logIn, randomIp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/011-product-inventory US3 (FR-010–FR-013, research R5, R6, tasks T030; quickstart 8–13):
// every customer action caps a quantity at what is in stock, the cart page reports lines that no
// longer fit without changing them, and checkout waits until they are fixed. Runs in the serial
// `catalog-mutating` project; it changes only products it creates.

test.describe.configure({ mode: "serial", timeout: 180_000 });

const createdIds: string[] = [];

test.afterAll(async () => {
  await deleteTempProducts(createdIds);
});

async function tempProduct(stock: number) {
  const product = await createTempProduct();
  createdIds.push(product.id);
  await setStock(product.id, stock);
  return product;
}

async function lineQuantity(email: string, productId: string): Promise<number | null> {
  const [row] = await sql<{ quantity: number }>(
    `select ci.quantity from cart_items ci join carts c on c.id = ci.cart_id join users u on u.id = c.user_id
     where u.email = $1 and ci.product_id = $2`,
    [email, productId],
  );
  return row?.quantity ?? null;
}

function line(page: Page, slug: string) {
  return page.locator(`[data-slot="cart-line"][data-product-slug="${slug}"]`);
}

async function customer(page: Page): Promise<string> {
  const { email } = await signUpAndVerify(page);
  await logIn(page, { email });
  return email;
}

async function noJsCopy(page: Page, browser: Browser, baseURL: string | undefined): Promise<Page> {
  const storageState = await page.context().storageState();
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState,
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  return context.newPage();
}

test("adding more than the stock adds what is available and says so (US3-1, FR-010)", async ({ page }) => {
  const product = await tempProduct(3);
  await addFromProductPage(page, product.slug, 5);
  await expect(page.locator('[data-slot="cart-toast"]')).toContainText(
    `Only 3 of ${product.nameEn} available. Your cart now has 3.`,
  );
  expect(await cartCount(page)).toBe(3);

  // Adding again never goes above the stock.
  await addFromProductPage(page, product.slug, 1);
  expect(await cartCount(page)).toBe(3);

  // The stepper on the cart page is capped too.
  await page.goto("/en/cart");
  await waitForHydration(page);
  await line(page, product.slug).locator('[data-slot="quantity-input"]').fill("2");
  await line(page, product.slug).locator('[data-slot="quantity-input"]').press("Enter");
  await expect.poll(() => cartCount(page)).toBe(2);
});

test("a line that no longer fits is reported, never changed, and blocks checkout (US3-2, US3-3, FR-011–FR-013)", async ({
  page,
  browser,
  baseURL,
}) => {
  const product = await tempProduct(5);
  const email = await customer(page);
  await addFromProductPage(page, product.slug, 3);
  await setStock(product.id, 1);

  for (let visit = 0; visit < 2; visit += 1) {
    await page.goto("/en/cart");
    await expect(line(page, product.slug)).toHaveAttribute("data-availability", "short");
    await expect(line(page, product.slug).locator('[data-slot="cart-line-stock"]')).toHaveText("Only 1 available");
    expect(await lineQuantity(email, product.id)).toBe(3);
  }
  await expect(page.locator('[data-slot="cart-needs-attention"]')).toContainText(
    "Some items need your attention before checkout.",
  );
  await expect(page.locator('[data-slot="cart-checkout"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="cart-checkout-unavailable"]')).toBeDisabled();
  await expectNoSeriousA11yIssues(page);

  for (const path of ["/en/checkout", "/en/checkout/review"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/en\/cart$/);
  }

  // "Change to 1" with JavaScript.
  await waitForHydration(page);
  await line(page, product.slug).getByRole("button", { name: "Change to 1" }).click();
  await expect(line(page, product.slug)).toHaveAttribute("data-availability", "ok");
  expect(await lineQuantity(email, product.id)).toBe(1);
  await expect(page.locator('[data-slot="cart-checkout"]')).toBeVisible();

  // And without it: the fix uses the stock read when it is clicked.
  await setStock(product.id, 3);
  await page.goto("/en/cart");
  await line(page, product.slug).locator('[data-slot="quantity-input"]').fill("3");
  await line(page, product.slug).locator('[data-slot="quantity-input"]').press("Enter");
  await expect.poll(() => lineQuantity(email, product.id)).toBe(3);
  await setStock(product.id, 2);
  const noJs = await noJsCopy(page, browser, baseURL);
  await noJs.goto("/en/cart");
  await line(noJs, product.slug).getByRole("button", { name: "Change to 2" }).click();
  await expect(line(noJs, product.slug)).toHaveAttribute("data-availability", "ok");
  expect(await lineQuantity(email, product.id)).toBe(2);
  await noJs.context().close();
});

test("a sold-out line can only be removed (US3-4)", async ({ page }) => {
  const product = await tempProduct(4);
  const other = await tempProduct(4);
  const email = await customer(page);
  await addFromProductPage(page, product.slug, 2);
  await addFromProductPage(page, other.slug, 1);
  await setStock(product.id, 0);
  await setStock(other.id, 0);

  for (const locale of ["en", "ar"] as const) {
    await page.goto(`/${locale}/cart`);
    await expect(line(page, product.slug)).toHaveAttribute("data-availability", "outOfStock");
    await expectNoSeriousA11yIssues(page);
  }
  await page.goto("/en/cart");
  await expect(line(page, product.slug).locator('[data-slot="cart-line-stock"]')).toHaveText(
    "Out of stock. Remove it to check out.",
  );
  await expect(line(page, product.slug).locator('[data-slot="cart-quantity-form"]')).toHaveCount(0);
  expect(await lineQuantity(email, product.id)).toBe(2);

  await waitForHydration(page);
  await line(page, product.slug).locator('[data-slot="cart-remove"]').click();
  await expect(line(page, product.slug)).toHaveCount(0);
  await line(page, other.slug).locator('[data-slot="cart-remove"]').click();
  await expect(line(page, other.slug)).toHaveCount(0);
});

test("a guest cart merged at login is capped at the stock (US3-5)", async ({ page }) => {
  const product = await tempProduct(4);
  const { email } = await signUpAndVerify(page);
  await addFromProductPage(page, product.slug, 4);
  await setStock(product.id, 2);
  await logIn(page, { email });
  expect(await lineQuantity(email, product.id)).toBe(2);
  await page.goto("/en/cart");
  await expect(page.locator('[data-slot="cart-notices"]')).toContainText("lowered to what we have in stock");
});
