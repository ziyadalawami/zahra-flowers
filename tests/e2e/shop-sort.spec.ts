import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import {
  ALL_SLUGS,
  cardSlugs,
  createdAtBySlug,
  expectedSlugs,
  expectedSortedSlugs,
  occasionSlugs,
} from "./helpers/shop";

// specs/010-product-extras US1 (sorting), FR-001 to FR-007, FR-014. Sample products only; "Most
// popular" needs orders and is checked in shop-pagination.spec.ts (catalog-mutating).

const CARDS = '[data-slot="shop-results"] [data-slot="product-card-link"]';

function sortSelect(page: Page, name: string | RegExp = "Sort by") {
  return page.getByRole("combobox", { name });
}

async function expectOrder(page: Page, slugs: readonly string[]) {
  await expect(page.locator(CARDS)).toHaveCount(slugs.length);
  expect(await cardSlugs(page)).toEqual(slugs);
}

async function waitForHydration(page: Page) {
  // The "Sort" button hides once the control is interactive.
  await expect(page.locator('[data-slot="listing-sort"] button[type="submit"]')).toBeHidden();
}

test.describe("sorting (US1)", () => {
  test("the shop starts in the store's order with Recommended selected", async ({ page }) => {
    await page.goto("/en/shop");
    await expect(sortSelect(page)).toHaveValue("recommended");
    await expectOrder(page, ALL_SLUGS);
  });

  test("each price sort orders by price, ties in the store's order", async ({ page }) => {
    await page.goto("/en/shop");
    await waitForHydration(page);
    await sortSelect(page).selectOption("price-asc");
    await expect(page).toHaveURL(/\/en\/shop\?sort=price-asc$/);
    await expectOrder(page, expectedSortedSlugs("", "price-asc"));
    await sortSelect(page).selectOption("price-desc");
    await expect(page).toHaveURL(/\/en\/shop\?sort=price-desc$/);
    await expectOrder(page, expectedSortedSlugs("", "price-desc"));
    await sortSelect(page).selectOption("recommended");
    await expect(page).toHaveURL(/\/en\/shop$/);
    await expectOrder(page, ALL_SLUGS);
  });

  test("newest puts the most recently added products first", async ({ page }) => {
    const createdAt = await createdAtBySlug();
    await page.goto("/en/shop?sort=newest");
    await expectOrder(page, expectedSortedSlugs("", "newest", null, createdAt));
  });

  test("a category, a search and an occasion page sort too", async ({ page }) => {
    await page.goto("/en/shop/bouquets?sort=price-desc");
    await expectOrder(page, expectedSortedSlugs("", "price-desc", "bouquets"));

    await page.goto("/en/shop?q=rose&sort=price-asc");
    await expectOrder(page, expectedSortedSlugs("q=rose", "price-asc"));

    const wedding = occasionSlugs("wedding");
    await page.goto("/en/occasions/wedding");
    await expect(sortSelect(page)).toHaveValue("recommended");
    await expectOrder(page, wedding);
    await waitForHydration(page);
    await sortSelect(page).selectOption("price-asc");
    await expect(page).toHaveURL(/\/en\/occasions\/wedding\?sort=price-asc$/);
    const byPrice = expectedSortedSlugs("occasion=wedding", "price-asc");
    await expectOrder(page, byPrice);
  });

  test("sorting keeps the filters, and filtering keeps the sort", async ({ page }) => {
    await page.goto("/en/shop?color=pink");
    await waitForHydration(page);
    await sortSelect(page).selectOption("price-desc");
    await expect(page).toHaveURL(/\/en\/shop\?color=pink&sort=price-desc$/);
    await expectOrder(page, expectedSortedSlugs("color=pink", "price-desc"));
    // Same products as the filter alone, only reordered (FR-006).
    expect([...(await cardSlugs(page))].sort()).toEqual([...expectedSlugs("color=pink")].sort());

    const filters = page.getByRole("complementary", { name: "Filters" });
    await filters.getByLabel("Red").check();
    await expect(page).toHaveURL(/\/en\/shop\?color=pink&color=red&sort=price-desc$/);
    await expectOrder(page, expectedSortedSlugs("color=pink&color=red", "price-desc"));
    await expect(page.locator('[data-slot="filters-clear"]')).toHaveAttribute("href", "/en/shop?sort=price-desc");
  });

  test("the language switch keeps the sort", async ({ page }) => {
    await page.goto("/en/shop?sort=price-asc");
    await page.getByRole("link", { name: "Switch to Arabic" }).first().click();
    await expect(page).toHaveURL(/\/ar\/shop\?sort=price-asc$/);
    await expect(sortSelect(page, "الترتيب حسب")).toHaveValue("price-asc");
    await expectOrder(page, expectedSortedSlugs("", "price-asc"));
  });

  test("an unknown sort shows the default order without an error", async ({ page }) => {
    const response = await page.goto("/en/shop?sort=nonsense");
    expect(response?.status()).toBe(200);
    await expect(sortSelect(page)).toHaveValue("recommended");
    await expectOrder(page, ALL_SLUGS);
  });

  test("a sorted view is not indexed and points to the plain path", async ({ page }) => {
    await page.goto("/en/shop?sort=newest");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, ?follow/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/shop$/);
    await page.goto("/en/occasions/wedding?color=pink");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, ?follow/);
    await page.goto("/en/shop");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  });

  test("works without JavaScript", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/en/shop?color=pink");
    await sortSelect(page).selectOption("price-asc");
    await page.locator('[data-slot="listing-sort"]').getByRole("button", { name: "Sort" }).click();
    await expect(page).toHaveURL(/\/en\/shop\?color=pink&sort=price-asc$/);
    await expectOrder(page, expectedSortedSlugs("color=pink", "price-asc"));
    await context.close();
  });

  for (const locale of ["en", "ar"] as const) {
    test(`has no serious accessibility issues (${locale})`, async ({ page }) => {
      await page.goto(`/${locale}/shop?sort=price-asc`);
      await expect(page.locator(CARDS).first()).toBeVisible();
      await expectNoSeriousA11yIssues(page);
    });
  }
});
