import { expect, test } from "@playwright/test";
import { OCCASION_SEEDS } from "../../prisma/seed-data/occasions";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { cardSlugs } from "./helpers/shop";

// specs/005-shop-discovery US4 (real home page content), FR-030 to FR-033.

const FEATURED = [...PRODUCT_SEEDS]
  .filter((product) => product.featured)
  .sort((a, b) => a.position - b.position)
  .slice(0, 4)
  .map((product) => product.slug);
const OCCASIONS = [...OCCASION_SEEDS].sort((a, b) => a.position - b.position);

test.describe("home page (US4)", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`hero, featured bouquets, then shop by occasion (${locale})`, async ({ page }) => {
      await page.goto(`/${locale}`);
      const main = page.locator("main");
      const hero = main.locator('[data-slot="hero-slider"]');
      const featured = main.locator('[data-slot="home-featured"]');
      const occasions = main.locator('[data-slot="home-occasions"]');
      await expect(hero).toBeVisible();
      await expect(featured).toBeVisible();
      await expect(occasions).toBeVisible();
      const [heroBox, featuredBox, occasionsBox] = await Promise.all([
        hero.boundingBox(),
        featured.boundingBox(),
        occasions.boundingBox(),
      ]);
      expect(heroBox!.y).toBeLessThan(featuredBox!.y);
      expect(featuredBox!.y).toBeLessThan(occasionsBox!.y);

      expect(FEATURED.length).toBeGreaterThan(0);
      expect(await cardSlugs(page)).toEqual(FEATURED);

      const tiles = occasions.locator('[data-slot="occasion-tile"]');
      // The home page shows the first four; the overview link leads to the rest.
      await expect(tiles).toHaveCount(4);
      for (const [index, occasion] of OCCASIONS.slice(0, 4).entries()) {
        await expect(tiles.nth(index)).toHaveAttribute("href", `/${locale}/occasions/${occasion.slug}`);
      }
    });
  }

  test("the view-all links go to the shop and the occasions", async ({ page }) => {
    await page.goto("/en");
    await page.locator('[data-slot="home-featured"]').getByRole("link", { name: "See all products" }).click();
    await expect(page).toHaveURL(/\/en\/shop$/);
    await page.goto("/en");
    await page.locator('[data-slot="home-occasions"]').getByRole("link", { name: "See all occasions" }).click();
    await expect(page).toHaveURL(/\/en\/occasions$/);
  });

  test("an occasion tile opens its page", async ({ page }) => {
    await page.goto("/ar");
    await page.locator('[data-slot="home-occasions"] [data-slot="occasion-tile"]').first().click();
    await expect(page).toHaveURL(new RegExp(`/ar/occasions/${OCCASIONS[0].slug}$`));
  });

  test("no hero slide mentions birthdays (constitution VII)", async ({ page }) => {
    for (const locale of ["en", "ar"]) {
      await page.goto(`/${locale}`);
      const text = await page.locator('[data-slot="hero-slider"]').textContent();
      expect(text ?? "").not.toMatch(/birthday|ميلاد/i);
    }
  });

  for (const locale of ["en", "ar"]) {
    test(`/${locale} has no serious accessibility issues`, async ({ page }) => {
      await page.goto(`/${locale}`);
      await expectNoSeriousA11yIssues(page);
    });
  }
});
