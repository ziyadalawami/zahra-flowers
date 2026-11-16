import type { Browser, Page } from "@playwright/test";
import { addFromProductPage, cartCount, guestToken } from "./helpers/cart";
import { expect, findUser, logIn, signUpAndVerify, sql, test } from "./helpers/users";

// specs/006-shopping-cart US4: guest carts, account carts and the merge at login (FR-024–FR-027,
// research R6, R7).

const BADGE = '[data-slot="cart-count"]';

async function logOut(page: Page, name: string): Promise<void> {
  await page.getByRole("banner").getByRole("button", { name: `Account menu for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toBeVisible();
}

/** Quantities on the cart page, by product slug, in display order. */
async function cartLines(page: Page): Promise<[string, string][]> {
  await page.goto("/en/cart");
  return page.locator('[data-slot="cart-line"]').evaluateAll((lines) =>
    lines.map((line) => [
      line.getAttribute("data-product-slug") ?? "",
      (line.querySelector('[data-slot="quantity-input"]') as HTMLInputElement | null)?.value ?? "",
    ]),
  );
}

/** A verified account whose saved cart holds `lines`, built in its own browser context. */
async function accountWithCart(
  browser: Browser,
  baseURL: string | undefined,
  lines: readonly [string, number][],
): Promise<{ email: string; name: string }> {
  const context = await browser.newContext({
    baseURL,
    extraHTTPHeaders: { "X-Forwarded-For": `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.7` },
  });
  const page = await context.newPage();
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  for (const [slug, quantity] of lines) {
    await addFromProductPage(page, slug, quantity);
  }
  await context.close();
  return account;
}

test.describe("guest and account carts (US4)", () => {
  test("a guest cart survives closing the browser (a new context with the same cookies)", async ({
    page,
    browser,
    baseURL,
  }) => {
    await addFromProductPage(page, "sunset-tulips", 2);
    const state = await page.context().storageState();
    const context = await browser.newContext({ baseURL, storageState: state });
    const again = await context.newPage();
    expect(await cartLines(again)).toEqual([["sunset-tulips", "2"]]);
    await context.close();
  });

  test("logging in merges the guest cart into the saved one and forgets the guest cookie", async ({
    page,
    browser,
    baseURL,
  }) => {
    const account = await accountWithCart(browser, baseURL, [
      ["blush-rose-posy", 3],
      ["keepsake-flower-box", 1],
    ]);

    await addFromProductPage(page, "sunset-tulips", 2);
    await addFromProductPage(page, "blush-rose-posy", 1);
    expect(await guestToken(page)).not.toBeNull();

    await logIn(page, { email: account.email });
    await expect(page.locator(BADGE)).toHaveText("7");
    expect(await guestToken(page)).toBeNull();
    expect(await cartLines(page)).toEqual([
      ["blush-rose-posy", "4"],
      ["keepsake-flower-box", "1"],
      ["sunset-tulips", "2"],
    ]);
    await expect(page.locator('[data-slot="cart-notices"]')).toHaveCount(0);
  });

  test("a merged quantity over 10 is capped, with a notice that stays until dismissed", async ({
    page,
    browser,
    baseURL,
  }) => {
    const account = await accountWithCart(browser, baseURL, [["blush-rose-posy", 8]]);
    await addFromProductPage(page, "blush-rose-posy", 5);
    await logIn(page, { email: account.email });

    expect(await cartLines(page)).toEqual([["blush-rose-posy", "10"]]);
    const notices = page.locator('[data-slot="cart-notices"]');
    await expect(notices).toContainText("Some quantities were lowered to 10");
    await page.reload();
    await expect(notices).toContainText("Some quantities were lowered to 10");

    await page.locator('[data-slot="cart-notices-dismiss"]').click();
    await expect(notices).toHaveCount(0);
    await page.reload();
    await expect(notices).toHaveCount(0);
  });

  test("two browsers logged in to one account share the cart", async ({ page, browser, baseURL }) => {
    const account = await accountWithCart(browser, baseURL, [["sunset-tulips", 1]]);
    await logIn(page, { email: account.email });

    const context = await browser.newContext({ baseURL });
    const other = await context.newPage();
    await logIn(other, { email: account.email });
    expect(await cartLines(other)).toEqual([["sunset-tulips", "1"]]);
    await addFromProductPage(other, "flame-tulip", 2);
    await context.close();

    expect(await cartLines(page)).toEqual([
      ["sunset-tulips", "1"],
      ["flame-tulip", "2"],
    ]);
  });

  test("logging out shows an empty cart; logging back in brings the saved one back", async ({ page }) => {
    const account = await signUpAndVerify(page);
    await logIn(page, { email: account.email });
    await addFromProductPage(page, "sunset-tulips", 3);
    await expect(page.locator(BADGE)).toHaveText("3");

    await logOut(page, account.name);
    await expect(page.locator(BADGE)).toHaveCount(0);
    expect(await cartLines(page)).toEqual([]);
    await expect(page.locator('[data-slot="cart-empty"]')).toBeVisible();

    await logIn(page, { email: account.email });
    await expect(page.locator(BADGE)).toHaveText("3");
    expect(await cartLines(page)).toEqual([["sunset-tulips", "3"]]);
  });

  test("products added as a guest are kept through sign-up, verification and the first login", async ({
    page,
  }) => {
    await addFromProductPage(page, "flame-tulip", 2);
    const account = await signUpAndVerify(page);
    await logIn(page, { email: account.email });
    expect(await cartLines(page)).toEqual([["flame-tulip", "2"]]);
    expect(await cartCount(page)).toBe(2);
  });

  test("when the session ends, the account cart is kept for the next login", async ({ page }) => {
    const account = await signUpAndVerify(page);
    await logIn(page, { email: account.email });
    await addFromProductPage(page, "sunset-tulips", 2);

    const user = await findUser(account.email);
    await sql("delete from sessions where user_id = $1", [user?.id]);
    expect(await cartLines(page)).toEqual([]);

    await logIn(page, { email: account.email });
    expect(await cartLines(page)).toEqual([["sunset-tulips", "2"]]);
  });
});
