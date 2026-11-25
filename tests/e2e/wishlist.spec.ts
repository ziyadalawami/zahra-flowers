import type { Page } from "@playwright/test";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { cartCount, nameOf } from "./helpers/cart";
import { PASSWORD, expect, logIn, signUpAndVerify, test } from "./helpers/users";
import { TOAST, cardHeart, insertSaved, pageHeart, savedSlugs, waitForHearts } from "./helpers/wishlist";

// specs/016-wishlist US1 (the heart). Each test uses a fresh account and its own client IP.

test.describe.configure({ timeout: 120_000 });

const ROSE = "blush-rose-posy";

/** Logs in on the login page the browser is already on (the guest flow lands there). */
async function logInHere(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe("the heart (US1)", () => {
  test("saving from a card fills the heart, keeps the page and agrees everywhere", async ({ page, browser, baseURL }) => {
    const account = await signUpAndVerify(page);
    await logIn(page, { email: account.email });

    await page.goto("/en/shop");
    await waitForHearts(page);
    const heart = cardHeart(page, ROSE);
    await heart.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await expect(heart).toHaveAttribute("aria-pressed", "false");
    await expect(heart).toHaveAccessibleName(`Save ${nameOf(ROSE)} to wishlist`);

    await heart.click();

    await expect(heart).toHaveAttribute("aria-pressed", "true");
    await expect(heart).toHaveAccessibleName(`Remove ${nameOf(ROSE)} from wishlist`);
    await expect(page.locator(TOAST)).toContainText(`${nameOf(ROSE)} was saved to your wishlist.`);
    await expect(page.locator(TOAST).getByRole("link", { name: "View wishlist" })).toHaveAttribute(
      "href",
      "/en/wishlist",
    );
    await expect(page).toHaveURL(/\/en\/shop$/);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
    await expect.poll(() => savedSlugs(account.email)).toEqual([ROSE]);

    // The product page agrees (FR-003), in both languages.
    await page.goto(`/en/products/${ROSE}`);
    await waitForHearts(page);
    await expect(pageHeart(page)).toHaveAttribute("aria-pressed", "true");
    await expect(pageHeart(page)).toContainText("Saved to wishlist");
    await page.goto("/ar/shop");
    await waitForHearts(page);
    await expect(cardHeart(page, ROSE)).toHaveAttribute("aria-pressed", "true");
    await expect(cardHeart(page, ROSE)).toHaveAccessibleName(`أزل ${nameOf(ROSE, "ar")} من قائمة الأمنيات`);

    // Another device logged in as the same customer sees it too (FR-024, SC-005).
    const other = await browser.newContext({ baseURL });
    const otherPage = await other.newPage();
    await logIn(otherPage, { email: account.email, password: PASSWORD });
    await otherPage.goto("/en/shop");
    await waitForHearts(otherPage);
    await expect(cardHeart(otherPage, ROSE)).toHaveAttribute("aria-pressed", "true");
    await other.close();
  });

  test("unsaving from the product page empties the heart, in Arabic", async ({ page }) => {
    const account = await signUpAndVerify(page);
    await logIn(page, { email: account.email });

    await page.goto(`/ar/products/${ROSE}`);
    await waitForHearts(page);
    const heart = pageHeart(page);
    await expect(heart).toContainText("احفظ في قائمة الأمنيات");
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(TOAST)).toContainText(`حُفظ ${nameOf(ROSE, "ar")} في قائمة أمنياتك.`);

    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(TOAST)).toContainText(`أُزيل ${nameOf(ROSE, "ar")} من قائمة أمنياتك.`);
    await expect.poll(() => savedSlugs(account.email)).toEqual([]);
  });

  test("a pressed heart on the shop has no serious accessibility issues", async ({ page }) => {
    const account = await signUpAndVerify(page);
    await logIn(page, { email: account.email });
    for (const locale of ["en", "ar"] as const) {
      await page.goto(`/${locale}/shop`);
      await waitForHearts(page);
      const heart = cardHeart(page, ROSE);
      if ((await heart.getAttribute("aria-pressed")) !== "true") {
        await heart.click();
        await expect(heart).toHaveAttribute("aria-pressed", "true");
      }
      await expectNoSeriousA11yIssues(page);
    }
  });
});

test.describe("guests are asked to log in (US2)", () => {
  test("a guest's heart leads to login and back to the same view, with the product saved", async ({ page, context }) => {
    const account = await signUpAndVerify(page);
    // Make sure this is a guest.
    await context.clearCookies();
    const view = "/en/shop?color=pink&sort=price-asc";
    await page.goto(view);
    await waitForHearts(page);
    const heart = cardHeart(page, ROSE);
    await expect(heart).toHaveAttribute("aria-pressed", "false");

    await heart.click();

    await expect(page).toHaveURL(/\/en\/login\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get("reason")).toBe("wishlist");
    expect(url.searchParams.get("wishlist")).toBe(ROSE);
    expect(url.searchParams.get("next")).toBe(view);
    await expect(page.locator('[data-slot="login-reason"]')).toContainText(
      "Please log in to save products to your wishlist.",
    );
    await expect.poll(() => savedSlugs(account.email)).toEqual([]);

    await logInHere(page, account.email);

    await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe(view);
    await waitForHearts(page);
    await expect(cardHeart(page, ROSE)).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => savedSlugs(account.email)).toEqual([ROSE]);
  });

  test("an already saved product stays saved once, and an unknown one is ignored", async ({ page, context }) => {
    const account = await signUpAndVerify(page);
    await insertSaved(account.email, [ROSE]);
    await context.clearCookies();

    await page.goto(`/en/login?reason=wishlist&next=${encodeURIComponent("/en/shop")}&wishlist=${ROSE}`);
    await logInHere(page, account.email);
    await expect(page).toHaveURL(/\/en\/shop$/);
    await expect.poll(() => savedSlugs(account.email)).toEqual([ROSE]);

    await context.clearCookies();
    await page.goto(`/en/login?reason=wishlist&next=${encodeURIComponent("/en/occasions")}&wishlist=no-such-product`);
    await logInHere(page, account.email);
    await expect(page).toHaveURL(/\/en\/occasions$/);
    await expect.poll(() => savedSlugs(account.email)).toEqual([ROSE]);
  });

  test("the login note is in Arabic on Arabic pages", async ({ page }) => {
    await page.goto(`/ar/products/${ROSE}`);
    await waitForHearts(page);
    await pageHeart(page).click();
    await expect(page).toHaveURL(/\/ar\/login\?/);
    await expect(page.locator('[data-slot="login-reason"]')).toContainText(
      "يُرجى تسجيل الدخول لحفظ المنتجات في قائمة أمنياتك.",
    );
  });
});

test.describe("the wishlist page (US3)", () => {
  const FIRST = "tulip-carnival";
  const SECOND = ROSE;
  const THIRD = "sunset-tulips";

  function row(page: Page, slug: string) {
    return page.locator(`[data-slot="wishlist-item"][data-product-slug="${slug}"]`);
  }

  test("lists saved products newest first; move and remove update everything", async ({ page }) => {
    const account = await signUpAndVerify(page);
    await logIn(page, { email: account.email });
    await insertSaved(account.email, [FIRST, SECOND, THIRD]);

    // Reached from the account menu (FR-010).
    await page.goto("/en");
    await waitForHearts(page);
    await page.getByRole("banner").getByRole("button", { name: `Account menu for ${account.name}` }).click();
    await page.getByRole("menuitem", { name: "My wishlist" }).click();
    await expect(page).toHaveURL(/\/en\/wishlist$/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    const rows = page.locator('[data-slot="wishlist-item"]');
    await expect(rows).toHaveCount(3);
    expect(await rows.evaluateAll((items) => items.map((item) => item.getAttribute("data-product-slug")))).toEqual([
      FIRST,
      SECOND,
      THIRD,
    ]);
    await expect(page.locator('[data-slot="wishlist-count"]')).toHaveText("3 products saved");
    await waitForHearts(page);

    // Move to cart (FR-012, SC-004).
    const before = await cartCount(page);
    await row(page, SECOND).getByRole("button", { name: `Move to cart: ${nameOf(SECOND)}` }).click();
    await expect(page.locator(TOAST)).toContainText(`${nameOf(SECOND)} was moved to your cart.`);
    await expect(page.locator(TOAST).getByRole("link", { name: "View cart" })).toHaveAttribute("href", "/en/cart");
    await expect(rows).toHaveCount(2);
    await expect(page.locator('[data-slot="wishlist-count"]')).toHaveText("2 products saved");
    expect(await cartCount(page)).toBe(before + 1);
    await expect.poll(() => savedSlugs(account.email)).toEqual([FIRST, THIRD]);

    // Remove (FR-015), then the empty state (FR-017).
    for (const slug of [FIRST, THIRD]) {
      await row(page, slug).getByRole("button", { name: `Remove ${nameOf(slug)} from wishlist` }).click();
      await expect(page.locator(TOAST)).toContainText(`${nameOf(slug)} was removed from your wishlist.`);
      await expect(row(page, slug)).toHaveCount(0);
    }
    const empty = page.locator('[data-slot="wishlist-empty"]');
    await expect(empty).toBeVisible();
    await expect(empty.getByRole("link", { name: "Browse the shop" })).toHaveAttribute("href", "/en/shop");
    await expect.poll(() => savedSlugs(account.email)).toEqual([]);
  });

  test("guests opening the page log in and come back to it", async ({ page, context }) => {
    const account = await signUpAndVerify(page);
    await context.clearCookies();
    await page.goto("/en/wishlist");
    await expect(page).toHaveURL(/\/en\/login\?/);
    expect(new URL(page.url()).searchParams.get("reason")).toBe("wishlist");
    await expect(page.locator('[data-slot="login-reason"]')).toBeVisible();
    await logInHere(page, account.email);
    await expect(page).toHaveURL(/\/en\/wishlist$/);
  });

  test("the list and the empty state have no serious accessibility issues", async ({ page }) => {
    const account = await signUpAndVerify(page);
    await logIn(page, { email: account.email });
    for (const locale of ["en", "ar"] as const) {
      await page.goto(`/${locale}/wishlist`);
      await expect(page.locator('[data-slot="wishlist-empty"]')).toBeVisible();
      await expectNoSeriousA11yIssues(page);
    }
    await insertSaved(account.email, [ROSE, FIRST]);
    for (const locale of ["en", "ar"] as const) {
      await page.goto(`/${locale}/wishlist`);
      await expect(page.locator('[data-slot="wishlist-item"]')).toHaveCount(2);
      await expectNoSeriousA11yIssues(page);
    }
  });
});
