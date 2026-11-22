import type { Browser, Page } from "@playwright/test";
import { expect, logIn, randomIp, signUpAndVerify, test } from "./helpers/users";
import { cartCount } from "./helpers/cart";
import { cardHeart, insertSaved, savedSlugs } from "./helpers/wishlist";

// specs/016-wishlist FR-006: the heart works without JavaScript. Logging in happens with
// JavaScript (the auth forms are outside this feature); the session is then copied into a
// context without it, as in account-no-js.spec.ts.

test.describe.configure({ timeout: 180_000 });

const ROSE = "blush-rose-posy";

async function customerWithoutJs(browser: Browser, baseURL: string | undefined): Promise<{ page: Page; email: string }> {
  const headers = { "X-Forwarded-For": randomIp() };
  const setup = await browser.newContext({ baseURL, extraHTTPHeaders: headers });
  const setupPage = await setup.newPage();
  const account = await signUpAndVerify(setupPage);
  await logIn(setupPage, { email: account.email });
  const storageState = await setup.storageState();
  await setup.close();
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: headers, javaScriptEnabled: false, storageState });
  return { page: await context.newPage(), email: account.email };
}

test("the heart saves and removes through form posts", async ({ browser, baseURL }) => {
  const { page, email } = await customerWithoutJs(browser, baseURL);

  await page.goto("/en/shop");
  // The static page doesn't know the visitor: hearts start as outlines (FR-006).
  await expect(cardHeart(page, ROSE)).toHaveAttribute("aria-pressed", "false");
  await cardHeart(page, ROSE).click();

  await expect(page).toHaveURL(/\/en\/shop$/);
  await expect(cardHeart(page, ROSE)).toHaveAttribute("aria-pressed", "true");
  const status = page.locator(`[data-product-slug="${ROSE}"] [data-slot="wishlist-heart-status"]`);
  await expect(status).toContainText("was saved to your wishlist.");
  expect(await savedSlugs(email)).toEqual([ROSE]);

  await cardHeart(page, ROSE).click();
  await expect(cardHeart(page, ROSE)).toHaveAttribute("aria-pressed", "false");
  await expect(status).toContainText("was removed from your wishlist.");
  expect(await savedSlugs(email)).toEqual([]);
});

test("a guest's heart redirects to the login page", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  await page.goto("/en/shop");
  await cardHeart(page, ROSE).click();
  await expect(page).toHaveURL(/\/en\/login\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get("reason")).toBe("wishlist");
  expect(url.searchParams.get("wishlist")).toBe(ROSE);
  expect(url.searchParams.get("next")).toBe("/en/shop");
  await context.close();
});

test("moving and removing on the wishlist page work through form posts", async ({ browser, baseURL }) => {
  const { page, email } = await customerWithoutJs(browser, baseURL);
  await insertSaved(email, [ROSE, "tulip-carnival"]);

  await page.goto("/en/wishlist");
  await page
    .locator(`[data-slot="wishlist-item"][data-product-slug="${ROSE}"]`)
    .getByRole("button", { name: "Move to cart: Blush Rose Posy" })
    .click();
  await expect(page).toHaveURL(/\/en\/wishlist\?notice=moved&product=blush-rose-posy$/);
  await expect(page.locator('[data-slot="wishlist-page-notice"]')).toContainText("Blush Rose Posy was moved to your cart.");
  await expect(page.locator('[data-slot="wishlist-item"]')).toHaveCount(1);
  expect(await savedSlugs(email)).toEqual(["tulip-carnival"]);
  expect(await cartCount(page)).toBe(1);

  await page.locator('[data-slot="wishlist-item"]').getByRole("button", { name: /^Remove .+ from wishlist$/ }).click();
  await expect(page.locator('[data-slot="wishlist-page-notice"]')).toContainText("was removed from your wishlist.");
  await expect(page.locator('[data-slot="wishlist-empty"]')).toBeVisible();
  expect(await savedSlugs(email)).toEqual([]);
});
