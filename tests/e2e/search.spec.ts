import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { ALL_SLUGS, cardSlugs, expectedSlugs } from "./helpers/shop";

// specs/005-shop-discovery US2 (search by name), FR-010 to FR-015, FR-025, FR-026, FR-029.

const PHONE = { width: 390, height: 844 };

function headerSearch(page: Page) {
  return page.getByRole("banner").getByRole("searchbox", { name: /Search products|ابحث في المنتجات/ });
}

async function expectResults(page: Page, search: string) {
  const expected = expectedSlugs(search);
  await expect(page.locator('[data-slot="shop-results"] [data-slot="product-card-link"]')).toHaveCount(
    expected.length,
  );
  expect(await cardSlugs(page)).toEqual(expected);
}

test.describe("search (US2)", () => {
  test("the desktop header box opens the shop with matching products", async ({ page }) => {
    await page.goto("/en/about");
    await headerSearch(page).fill("tulip");
    await headerSearch(page).press("Enter");
    await expect(page).toHaveURL(/\/en\/shop\?q=tulip$/);
    await expectResults(page, "q=tulip");
    expect(await cardSlugs(page)).toEqual(["tulip-carnival", "flame-tulip", "sunset-tulips"]);
    await expect(page.locator('[data-slot="result-count"]')).toHaveText("3 products match");
    await expect(page.getByRole("link", { name: "Remove Search: tulip" })).toBeVisible();
    // The box keeps the query on the shop.
    await expect(headerSearch(page)).toHaveValue("tulip");
  });

  test("a search from a category page covers every category", async ({ page }) => {
    await page.goto("/en/shop/plants");
    await headerSearch(page).fill("rose");
    await headerSearch(page).press("Enter");
    await expect(page).toHaveURL(/\/en\/shop\?q=rose$/);
    await expectResults(page, "q=rose");
  });

  test("Arabic search and its spelling variants", async ({ page }) => {
    await page.goto("/ar/shop?q=" + encodeURIComponent("توليب"));
    await expectResults(page, "q=توليب");
    expect(await cardSlugs(page)).toHaveLength(3);

    await page.goto("/ar/shop?q=" + encodeURIComponent("تُوليب"));
    await expectResults(page, "q=تُوليب");
    expect(await cardSlugs(page)).toHaveLength(3);

    await page.goto("/ar/shop?q=" + encodeURIComponent("التوليب"));
    await expectResults(page, "q=التوليب");
    expect(await cardSlugs(page)).toEqual(["tulip-carnival"]);
  });

  test("an Arabic query on the English shop finds the English card", async ({ page }) => {
    await page.goto("/en/shop?q=" + encodeURIComponent("كرنفال"));
    expect(await cardSlugs(page)).toEqual(["tulip-carnival"]);
    await expect(page.locator('[data-slot="product-card-link"]').first()).toContainText("Tulip Carnival");
  });

  test("case and surrounding spaces are ignored", async ({ page }) => {
    await page.goto("/en/shop?q=" + encodeURIComponent("  TULIP  "));
    expect(await cardSlugs(page)).toEqual(["tulip-carnival", "flame-tulip", "sunset-tulips"]);
  });

  test("no results repeat the query and offer Clear all", async ({ page }) => {
    await page.goto("/en/shop?q=orchid");
    const empty = page.locator('[data-slot="shop-no-results"]');
    await expect(empty).toContainText("orchid");
    await empty.getByRole("link", { name: "Clear all" }).click();
    await expect(page).toHaveURL(/\/en\/shop$/);
    expect(await cardSlugs(page)).toEqual(ALL_SLUGS);
  });

  test("an empty query shows every product", async ({ page }) => {
    await page.goto("/en/shop?q=");
    expect(await cardSlugs(page)).toEqual(ALL_SLUGS);
    await expect(page.locator('[data-slot="active-filters"]')).toHaveCount(0);
  });

  test("long queries and markup are handled as plain text", async ({ page }) => {
    const long = "a".repeat(150);
    const response = await page.goto(`/en/shop?q=${long}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator('[data-slot="shop-no-results"]')).toBeVisible();

    let dialogs = 0;
    page.on("dialog", (dialog) => {
      dialogs += 1;
      void dialog.dismiss();
    });
    await page.goto("/en/shop?q=" + encodeURIComponent("<script>alert(1)</script>"));
    await expect(page.locator('[data-slot="shop-no-results"]')).toContainText("<script>alert(1)</script>");
    expect(dialogs).toBe(0);
  });

  test("a copied address reproduces the results, and switching language keeps it", async ({ page }) => {
    await page.goto("/en/shop?q=rose");
    const before = await cardSlugs(page);
    await page.goto(page.url());
    expect(await cardSlugs(page)).toEqual(before);
    await page.getByRole("link", { name: "Switch to Arabic" }).first().click();
    await expect(page).toHaveURL(/\/ar\/shop\?q=rose$/);
    expect(await cardSlugs(page)).toEqual(before);
  });

  test("searched pages are not indexed and point to the plain shop", async ({ page }) => {
    await page.goto("/en/shop?q=rose");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/shop$/);
  });

  test("the phone search icon opens a search row", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/en");
    await page.locator('[data-slot="search-toggle"] summary').click();
    const field = page.locator("#header-search-panel");
    await expect(field).toBeFocused();
    await field.fill("tulip");
    await field.press("Enter");
    await expect(page).toHaveURL(/\/en\/shop\?q=tulip$/);
    expect(await cardSlugs(page)).toHaveLength(3);
  });

  test("the phone search row closes when its results arrive, on a new page, and on Escape", async ({ page }) => {
    await page.setViewportSize(PHONE);
    const toggle = page.locator('[data-slot="search-toggle"]');
    const field = page.locator("#header-search-panel");
    await page.goto("/en/shop");
    await toggle.locator("summary").click();
    await field.fill("tulip");
    await field.press("Enter");
    await expect(page).toHaveURL(/\/en\/shop\?q=tulip$/);
    await expect(toggle).not.toHaveAttribute("open");

    await toggle.locator("summary").click();
    await expect(field).toBeFocused();
    await page.locator('[data-slot="product-card-link"]').first().click();
    await expect(page).toHaveURL(/\/en\/products\//);
    await expect(toggle).not.toHaveAttribute("open");

    await toggle.locator("summary").click();
    await expect(field).toBeFocused();
    await field.press("Escape");
    await expect(toggle).not.toHaveAttribute("open");
    await expect(toggle.locator("summary")).toBeFocused();
  });

  test("the phone search row and the phone menu close each other", async ({ page }) => {
    await page.setViewportSize(PHONE);
    const toggle = page.locator('[data-slot="search-toggle"]');
    const menuButton = page.locator('[data-slot="mobile-menu-button"]');
    await page.goto("/en/shop");
    await toggle.locator("summary").click();
    await expect(page.locator("#header-search-panel")).toBeFocused();
    await menuButton.click();
    await expect(menuButton).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).not.toHaveAttribute("open");

    await toggle.locator("summary").click();
    await expect(toggle).toHaveAttribute("open");
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
  });

  for (const path of ["/en/shop?q=tulip", "/ar/shop?q=" + encodeURIComponent("توليب")]) {
    test(`${decodeURIComponent(path)} has no serious accessibility issues`, async ({ page }) => {
      await page.goto(path);
      await expectNoSeriousA11yIssues(page);
    });
  }
});

test.describe("search without JavaScript (FR-026)", () => {
  test.use({ javaScriptEnabled: false });

  test("the desktop box submits as a normal form", async ({ page }) => {
    await page.goto("/en");
    await headerSearch(page).fill("tulip");
    await headerSearch(page).press("Enter");
    await expect(page).toHaveURL(/\/en\/shop\?q=tulip$/);
    expect(await cardSlugs(page)).toEqual(["tulip-carnival", "flame-tulip", "sunset-tulips"]);
  });

  test("the phone toggle opens and its form submits", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/ar");
    await page.locator('[data-slot="search-toggle"] summary').click();
    const field = page.locator("#header-search-panel");
    await field.fill("توليب");
    await field.press("Enter");
    await expect(page).toHaveURL(/\/ar\/shop\?q=/);
    expect(await cardSlugs(page)).toHaveLength(3);
  });
});
