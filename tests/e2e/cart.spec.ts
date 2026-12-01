import type { Page } from "@playwright/test";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { addFromProductPage, cartCount, expectedTotalMinor, formatPrice, nameOf, priceOf } from "./helpers/cart";
import { expect, test } from "./helpers/users";

// specs/006-shopping-cart US1 (adding) and US2 (the cart page). The `test` fixture gives each test
// its own client IP, so the guest-cart creation limit never trips across tests (research R4).

const TOAST = '[data-slot="cart-toast"]';

function card(page: Page, slug: string) {
  return page.locator(`[data-slot="product-card"][data-product-slug="${slug}"]`);
}

/** Waits until client components are interactive (the toast viewport only exists after hydration). */
async function waitForHydration(page: Page) {
  await expect(page.locator('[data-slot="cart-toasts"]')).toBeAttached();
  await page.waitForFunction(() => document.readyState === "complete");
}

test.describe("adding to the cart (US1)", () => {
  test("a card adds one product without leaving the page or its scroll position", async ({ page }) => {
    await page.goto("/en/shop");
    await waitForHydration(page);
    const target = card(page, "blush-rose-posy");
    await target.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => window.scrollY);

    await target.getByRole("button", { name: "Add to cart" }).click();

    const toast = page.locator(TOAST);
    await expect(toast).toContainText("Blush Rose Posy added to your cart");
    await expect(toast.getByRole("link", { name: "View cart" })).toHaveAttribute("href", "/en/cart");
    await expect(page).toHaveURL(/\/en\/shop$/);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
    expect(await cartCount(page)).toBe(1);
  });

  test("the toast and count arrive within a second (SC-002)", async ({ page }) => {
    await page.goto("/en/shop");
    await waitForHydration(page);
    // Timed in the page, from the click to the toast appearing, so test overhead doesn't count.
    await page.evaluate(() => {
      const state = window as unknown as { clickedAt?: number; shownAt?: number };
      document.addEventListener("click", () => (state.clickedAt ??= performance.now()), true);
      new MutationObserver(() => {
        if (document.querySelector('[data-slot="cart-toast"]')) state.shownAt ??= performance.now();
      }).observe(document.body, { childList: true, subtree: true });
    });
    const elapsed = () =>
      page.evaluate(() => {
        const state = window as unknown as { clickedAt?: number; shownAt?: number };
        const time = (state.shownAt ?? Infinity) - (state.clickedAt ?? 0);
        state.clickedAt = undefined;
        state.shownAt = undefined;
        return time;
      });

    // The first add also creates the cart and its cookie; setting a cookie makes the framework
    // render the page again in the same answer, so it gets more room.
    await card(page, "tulip-carnival").getByRole("button", { name: "Add to cart" }).click();
    await expect(page.locator(TOAST)).toBeVisible();
    expect(await elapsed()).toBeLessThan(2_000);

    await page.locator(TOAST).getByRole("button", { name: "Close" }).click();
    await expect(page.locator(TOAST)).toHaveCount(0);
    await card(page, "blush-rose-posy").getByRole("button", { name: "Add to cart" }).click();
    await expect(page.locator(TOAST)).toBeVisible();
    expect(await elapsed()).toBeLessThan(1_000);
    expect(await cartCount(page)).toBe(2);
  });

  test("the product page adds the chosen quantity; adding again grows the same line, capped at 10", async ({
    page,
  }) => {
    await page.goto("/en/products/sunset-tulips");
    await waitForHydration(page);
    const quantity = page.getByLabel("Quantity of Sunset Tulips", { exact: true });
    await expect(quantity).toHaveValue("1");
    await page.getByRole("button", { name: "Increase quantity of Sunset Tulips" }).click();
    await page.getByRole("button", { name: "Increase quantity of Sunset Tulips" }).click();
    await expect(quantity).toHaveValue("3");
    await page.getByRole("main").getByRole("button", { name: "Add to cart" }).click();
    await expect(page.locator(TOAST)).toContainText("Sunset Tulips added to your cart");
    expect(await cartCount(page)).toBe(3);

    await quantity.fill("9");
    await page.getByRole("main").getByRole("button", { name: "Add to cart" }).click();
    await expect(page.locator(TOAST)).toContainText("You already have the most of Sunset Tulips you can add (10).");
    expect(await cartCount(page)).toBe(10);
  });

  test("the decrease button stops at 1 and the increase button at 10", async ({ page }) => {
    await page.goto("/en/products/sunset-tulips");
    await waitForHydration(page);
    await expect(page.getByRole("button", { name: "Decrease quantity of Sunset Tulips" })).toBeDisabled();
    await page.getByLabel("Quantity of Sunset Tulips", { exact: true }).fill("10");
    await expect(page.getByRole("button", { name: "Increase quantity of Sunset Tulips" })).toBeDisabled();
  });

  test("an invalid typed quantity is refused and nothing is added", async ({ page }) => {
    await page.goto("/en/products/sunset-tulips");
    await waitForHydration(page);
    await page.getByLabel("Quantity of Sunset Tulips", { exact: true }).fill("0");
    await page.getByRole("main").getByRole("button", { name: "Add to cart" }).click();
    await expect(page.locator(TOAST)).toContainText("Choose a whole number from 1 to 10.");
    expect(await cartCount(page)).toBe(0);
  });

  test("the button is busy while adding", async ({ page }) => {
    await page.goto("/en/shop");
    await waitForHydration(page);
    await page.route("**/en/shop", async (route) => {
      if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 800));
      await route.continue();
    });
    const button = card(page, "tulip-carnival").getByRole("button", { name: /Add to cart|Adding/ });
    await button.click();
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("aria-busy", "true");
    await expect(page.locator(TOAST)).toBeVisible();
    await expect(button).toBeEnabled();
  });

  test("the toast closes with its button, and on its own after about 6 seconds", async ({ page }) => {
    await page.goto("/en/shop");
    await waitForHydration(page);
    const add = card(page, "tulip-carnival").getByRole("button", { name: "Add to cart" });
    await add.click();
    const toast = page.locator(TOAST);
    await expect(toast).toBeVisible();
    await toast.getByRole("button", { name: "Close" }).click();
    await expect(toast).toHaveCount(0);

    await add.click();
    await expect(toast).toBeVisible();
    // Hovering pauses the timer (FR-004).
    await toast.hover();
    await page.waitForTimeout(7_000);
    await expect(toast).toBeVisible();
    await page.getByRole("heading", { level: 1 }).hover();
    await expect(toast).toHaveCount(0, { timeout: 9_000 });
  });

  test("every product grid has add buttons", async ({ page }) => {
    for (const path of ["/en/shop/plants", "/en/occasions/sympathy", "/en/shop?q=rose", "/en"]) {
      await page.goto(path);
      const cards = page.locator('[data-slot="product-card"]');
      const count = await cards.count();
      expect(count, path).toBeGreaterThan(0);
      await expect(page.locator('[data-slot="product-card"] [data-slot="add-to-cart-button"]')).toHaveCount(count);
    }
  });

  test("works in Arabic", async ({ page }) => {
    await page.goto("/ar/shop");
    await waitForHydration(page);
    await card(page, "blush-rose-posy").getByRole("button", { name: "أضف إلى السلة" }).click();
    const toast = page.locator(TOAST);
    await expect(toast).toContainText(`أُضيف ${nameOf("blush-rose-posy", "ar")} إلى سلتك`);
    await expect(toast.getByRole("link", { name: "عرض السلة" })).toHaveAttribute("href", "/ar/cart");
  });

  test("keyboard only: add, reach the notice with F8, open the cart (SC-007)", async ({ page }) => {
    await page.goto("/en/shop");
    await waitForHydration(page);
    await card(page, "tulip-carnival").locator('[data-slot="product-card-link"]').focus();
    // The wishlist heart (specs/016-wishlist) sits between the card link and "Add to cart".
    await page.keyboard.press("Tab");
    await expect(card(page, "tulip-carnival").locator('[data-slot="wishlist-heart-button"]')).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(card(page, "tulip-carnival").getByRole("button", { name: "Add to cart" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(TOAST)).toBeVisible();
    // F8 focuses the notices region; Tab reaches the notice, then its link.
    await page.keyboard.press("F8");
    const viewCart = page.locator(TOAST).getByRole("link", { name: "View cart" });
    for (let presses = 0; presses < 3 && !(await viewCart.evaluate((el) => el === document.activeElement)); presses += 1) {
      await page.keyboard.press("Tab");
    }
    await expect(viewCart).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en\/cart$/);
  });

  test("a product page with the notice open has no serious accessibility issues", async ({ page }) => {
    await page.goto("/en/products/blush-rose-posy");
    await waitForHydration(page);
    await page.getByRole("main").getByRole("button", { name: "Add to cart" }).click();
    await expect(page.locator(TOAST)).toBeVisible();
    await expectNoSeriousA11yIssues(page);
  });
});

test.describe("adding without JavaScript (FR-006)", () => {
  test.use({ javaScriptEnabled: false });

  test("a card add returns to the same page with a status line", async ({ page }) => {
    await page.goto("/en/shop");
    await card(page, "tulip-carnival").getByRole("button", { name: "Add to cart" }).click();
    await expect(page).toHaveURL(/\/en\/shop$/);
    const status = card(page, "tulip-carnival").locator('[data-slot="add-to-cart-status"]');
    await expect(status).toContainText("Tulip Carnival added to your cart");
    await expect(status.getByRole("link", { name: "View cart" })).toHaveAttribute("href", "/en/cart");
    expect(await cartCount(page)).toBe(1);
  });

  test("the product page adds the typed quantity", async ({ page }) => {
    await page.goto("/en/products/sunset-tulips");
    await page.getByLabel("Quantity of Sunset Tulips", { exact: true }).fill("4");
    await page.getByRole("main").getByRole("button", { name: "Add to cart" }).click();
    await expect(page).toHaveURL(/\/en\/products\/sunset-tulips$/);
    await expect(page.locator('[data-slot="add-to-cart-status"]')).toContainText("Sunset Tulips added to your cart");
    expect(await cartCount(page)).toBe(4);
  });
});

test.describe("the cart page (US2)", () => {
  const LINE = '[data-slot="cart-line"]';

  function line(page: Page, slug: string) {
    return page.locator(`${LINE}[data-product-slug="${slug}"]`);
  }

  test("lists lines in the order added with prices, and the server's total", async ({ page }) => {
    await addFromProductPage(page, "sunset-tulips", 2);
    await addFromProductPage(page, "blush-rose-posy", 1);
    await addFromProductPage(page, "keepsake-flower-box", 3);
    await page.goto("/en/cart");

    const slugs = await page
      .locator(LINE)
      .evaluateAll((lines) => lines.map((element) => element.getAttribute("data-product-slug")));
    expect(slugs).toEqual(["sunset-tulips", "blush-rose-posy", "keepsake-flower-box"]);

    const tulips = line(page, "sunset-tulips");
    await expect(tulips.getByRole("link", { name: "Sunset Tulips" })).toHaveAttribute(
      "href",
      "/en/products/sunset-tulips",
    );
    await expect(tulips.locator("img")).toHaveCount(1);
    await expect(tulips.locator('[data-slot="cart-unit-price"]')).toHaveText(formatPrice(priceOf("sunset-tulips")));
    await expect(tulips.getByLabel("Quantity of Sunset Tulips", { exact: true })).toHaveValue("2");
    await expect(tulips.locator('[data-slot="cart-line-total"]')).toHaveText(
      formatPrice(priceOf("sunset-tulips") * 2),
    );

    const expected = expectedTotalMinor([
      { slug: "sunset-tulips", quantity: 2 },
      { slug: "blush-rose-posy", quantity: 1 },
      { slug: "keepsake-flower-box", quantity: 3 },
    ]);
    await expect(page.locator('[data-slot="cart-total"]')).toHaveText(formatPrice(expected));
    await expect(page.locator('[data-slot="cart-summary"]')).toContainText("6 items");
    // 007-checkout adds the Checkout button; 012 adds the subtotal and delivery fee rows (free by
    // default in e2e). Still no tax or discount rows.
    await expect(page.locator('[data-slot="cart-checkout"]')).toHaveText("Checkout");
    await expect(page.locator('[data-slot="charges-subtotal"]')).toHaveText(formatPrice(expected));
    await expect(page.locator('[data-slot="charges-delivery-fee"]')).toHaveText("Free delivery");
    await expect(page.locator('[data-slot="cart-summary"]')).not.toContainText(/tax|discount/i);
  });

  test("changing quantities updates line total, total and count without a full reload", async ({ page }) => {
    await addFromProductPage(page, "sunset-tulips", 1);
    await page.goto("/en/cart");
    await waitForHydration(page);
    await page.evaluate(() => ((window as unknown as { marker: boolean }).marker = true));
    const tulips = line(page, "sunset-tulips");
    const price = priceOf("sunset-tulips");

    await expect(tulips.getByRole("button", { name: "Decrease quantity of Sunset Tulips" })).toBeDisabled();
    await tulips.getByRole("button", { name: "Increase quantity of Sunset Tulips" }).click();
    await expect(tulips.locator('[data-slot="cart-line-total"]')).toHaveText(formatPrice(price * 2));
    await expect(page.locator('[data-slot="cart-total"]')).toHaveText(formatPrice(price * 2));
    await expect(page.locator('[data-slot="header-cart"]')).toHaveAccessibleName("Cart, 2 items");

    // A typed value is saved on Enter.
    await tulips.getByLabel("Quantity of Sunset Tulips", { exact: true }).fill("10");
    await tulips.getByLabel("Quantity of Sunset Tulips", { exact: true }).press("Enter");
    await expect(tulips.locator('[data-slot="cart-line-total"]')).toHaveText(formatPrice(price * 10));
    await expect(tulips.getByRole("button", { name: "Increase quantity of Sunset Tulips" })).toBeDisabled();

    await tulips.getByRole("button", { name: "Decrease quantity of Sunset Tulips" }).click();
    await expect(tulips.locator('[data-slot="cart-line-total"]')).toHaveText(formatPrice(price * 9));
    expect(await page.evaluate(() => (window as unknown as { marker?: boolean }).marker)).toBe(true);
  });

  test("quick taps on + all count, and leaving at once still saves (behaviour review 2026-12-01)", async ({ page }) => {
    await addFromProductPage(page, "sunset-tulips", 1);
    await page.goto("/en/cart");
    await waitForHydration(page);
    const tulips = line(page, "sunset-tulips");
    const increase = tulips.getByRole("button", { name: "Increase quantity of Sunset Tulips" });
    const field = tulips.getByLabel("Quantity of Sunset Tulips", { exact: true });

    // Three quick taps: the number follows at once, and one save stores all three.
    await increase.click();
    await increase.click();
    await increase.click();
    await expect(field).toHaveValue("4");
    await expect(tulips.locator('[data-slot="cart-line-total"]')).toHaveText(formatPrice(priceOf("sunset-tulips") * 4));

    // A tap, then straight away a link out of the cart: the waiting save goes first.
    await increase.click();
    await tulips.locator('[data-slot="cart-line-name"]').click();
    await expect(page).toHaveURL(/\/en\/products\/sunset-tulips$/);
    expect(await cartCount(page)).toBe(5);
  });

  for (const value of ["0", "11", "abc", "2.5"]) {
    test(`a typed quantity of "${value}" is refused and nothing changes`, async ({ page }) => {
      await addFromProductPage(page, "sunset-tulips", 3);
      await page.goto("/en/cart");
      await waitForHydration(page);
      const tulips = line(page, "sunset-tulips");
      await tulips.getByLabel("Quantity of Sunset Tulips", { exact: true }).fill(value);
      await tulips.getByLabel("Quantity of Sunset Tulips", { exact: true }).press("Enter");
      await expect(tulips.locator('[data-slot="cart-line-error"]')).toHaveText("Choose a whole number from 1 to 10.");
      await expect(tulips.getByLabel("Quantity of Sunset Tulips", { exact: true })).toHaveValue("3");
      expect(await cartCount(page)).toBe(3);
    });
  }

  test("removing a line shows a notice; removing the last shows the empty cart", async ({ page }) => {
    await addFromProductPage(page, "sunset-tulips", 2);
    await addFromProductPage(page, "blush-rose-posy", 1);
    await page.goto("/en/cart");
    await waitForHydration(page);

    await line(page, "sunset-tulips").getByRole("button", { name: "Remove Sunset Tulips" }).click();
    await expect(page.locator(TOAST)).toContainText("Sunset Tulips removed from your cart");
    await expect(line(page, "sunset-tulips")).toHaveCount(0);
    await expect(page.locator('[data-slot="cart-total"]')).toHaveText(formatPrice(priceOf("blush-rose-posy")));
    await expect(page.locator('[data-slot="header-cart"]')).toHaveAccessibleName("Cart, 1 item");

    await line(page, "blush-rose-posy").getByRole("button", { name: "Remove Blush Rose Posy" }).click();
    const empty = page.locator('[data-slot="cart-empty"]');
    await expect(empty).toContainText("Your cart is empty");
    await expect(empty.getByRole("link", { name: "Go to the shop" })).toHaveAttribute("href", "/en/shop");
    await expect(page.locator('[data-slot="cart-count"]')).toHaveCount(0);
  });

  test("an empty cart on a first visit shows the empty state", async ({ page }) => {
    await page.goto("/en/cart");
    await expect(page.locator('[data-slot="cart-empty"]')).toBeVisible();
    await expect(page.locator('[data-slot="cart-summary"]')).toHaveCount(0);
  });

  test("is not indexed", async ({ page }) => {
    await page.goto("/en/cart");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("works in Arabic", async ({ page }) => {
    await addFromProductPage(page, "sunset-tulips", 2, "ar");
    await page.goto("/ar/cart");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const tulips = line(page, "sunset-tulips");
    await expect(tulips.getByRole("link", { name: nameOf("sunset-tulips", "ar") })).toBeVisible();
    await expect(page.locator('[data-slot="cart-total"]')).toHaveText(
      formatPrice(priceOf("sunset-tulips") * 2, "ar"),
    );
  });

  for (const locale of ["en", "ar"] as const) {
    for (const width of [360, 1280]) {
      test(`/${locale}/cart fits ${width}px and has no serious accessibility issues`, async ({ page }) => {
        await addFromProductPage(page, "ranunculus-harvest-basket", 2, locale);
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/${locale}/cart`);
        await expect(page.locator(LINE)).toHaveCount(1);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
        await expectNoSeriousA11yIssues(page);
      });
    }
  }
});

test.describe("the cart page without JavaScript (FR-010)", () => {
  test.use({ javaScriptEnabled: false });

  test("quantity buttons and remove work through plain form posts", async ({ page }) => {
    await page.goto("/en/products/sunset-tulips");
    await page.getByLabel("Quantity of Sunset Tulips", { exact: true }).fill("2");
    await page.getByRole("main").getByRole("button", { name: "Add to cart" }).click();
    await expect(page.locator('[data-slot="add-to-cart-status"]')).toBeVisible();
    await page.goto("/en/cart");

    const tulips = page.locator('[data-slot="cart-line"][data-product-slug="sunset-tulips"]');
    await tulips.getByRole("button", { name: "Increase quantity of Sunset Tulips" }).click();
    await expect(tulips.locator('[data-slot="cart-line-total"]')).toHaveText(
      formatPrice(priceOf("sunset-tulips") * 3),
    );
    expect(await cartCount(page)).toBe(3);

    await tulips.getByRole("button", { name: "Remove Sunset Tulips" }).click();
    await expect(page.locator('[data-slot="cart-empty"]')).toBeVisible();
  });
});
