import { expect, test, type Page } from "@playwright/test";
import { OCCASION_SEEDS } from "../../prisma/seed-data/occasions";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { expectNoSeriousA11yIssues } from "./helpers/axe";

// specs/005-shop-discovery US1 (shop by occasion), FR-001 to FR-009.

const ORDERED = [...OCCASION_SEEDS].sort((a, b) => a.position - b.position);
const BY_POSITION = [...PRODUCT_SEEDS].sort((a, b) => a.position - b.position);

function productsFor(slug: string) {
  return BY_POSITION.filter((product) => product.occasionSlugs.includes(slug as never));
}

function mainNav(page: Page) {
  return page.getByRole("navigation", { name: "Main navigation" });
}

async function cardSlugs(page: Page): Promise<string[]> {
  const hrefs = await page.locator('[data-slot="product-card-link"]').evaluateAll((cards) =>
    cards.map((card) => card.getAttribute("href") ?? ""),
  );
  return hrefs.map((href) => href.split("/").pop() ?? "");
}

test.describe("occasions (US1)", () => {
  test("the header has Occasions between Shop and About, current on occasion pages", async ({
    page,
  }) => {
    await page.goto("/en");
    await expect(mainNav(page).getByRole("link")).toHaveText([
      "Home",
      "Shop",
      "Occasions",
      "About",
      "Contact",
    ]);
    await mainNav(page).getByRole("link", { name: "Occasions" }).click();
    await expect(page).toHaveURL(/\/en\/occasions$/);
    await expect(mainNav(page).getByRole("link", { name: "Occasions" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.goto("/en/occasions/thank-you");
    await expect(mainNav(page).getByRole("link", { name: "Occasions" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("the mobile menu lists Occasions too", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/en");
    await page.getByRole("button", { name: "Open menu" }).click();
    // Below `lg` the desktop navigation is hidden, so the visible landmark is the menu's.
    await expect(mainNav(page).getByRole("link")).toHaveText([
      "Home",
      "Shop",
      "Occasions",
      "About",
      "Contact",
    ]);
  });

  for (const locale of ["en", "ar"] as const) {
    test(`the overview opens with a photo and lists the eight occasions in order (${locale})`, async ({
      page,
    }) => {
      await page.goto(`/${locale}/occasions`);
      const hero = page.locator('[data-slot="occasion-hero"] img');
      await expect(hero).toBeVisible();
      const tiles = page.locator('[data-slot="occasion-tile"]');
      await expect(tiles).toHaveCount(8);
      await expect(tiles.getByRole("heading")).toHaveText(
        ORDERED.map((occasion) => (locale === "en" ? occasion.nameEn : occasion.nameAr)),
      );
      for (const [index, occasion] of ORDERED.entries()) {
        await expect(tiles.nth(index)).toHaveAttribute(
          "href",
          `/${locale}/occasions/${occasion.slug}`,
        );
        // Each occasion has its own photo; it is decorative, the name labels the link.
        await expect(tiles.nth(index).locator("img")).toHaveAttribute("alt", "");
      }
      // The photo comes before the tiles (constitution VII: photos lead).
      const heroBox = await page.locator('[data-slot="occasion-hero"]').boundingBox();
      const gridBox = await page.locator('[data-slot="occasion-grid"]').boundingBox();
      expect(heroBox!.y).toBeLessThan(gridBox!.y);
    });
  }

  test("each occasion page lists exactly its products, under the occasion's own photo", async ({
    page,
  }) => {
    for (const occasion of ORDERED) {
      await page.goto(`/en/occasions/${occasion.slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(occasion.nameEn);
      await expect(page.getByText(occasion.descriptionEn)).toBeVisible();
      const expected = productsFor(occasion.slug);
      await expect(page.locator('[data-slot="product-card-link"]')).toHaveCount(expected.length);
      expect(await cardSlugs(page)).toEqual(expected.map((product) => product.slug));
      await expect(page.locator('[data-slot="occasion-hero"] img')).toHaveAttribute("alt", /.+/);
      await expect(page.locator('[data-slot="occasion-hero"] img')).toBeVisible();
    }
  });

  test("a product in two occasions appears on both pages", async ({ page }) => {
    const both = PRODUCT_SEEDS.find(
      (product) =>
        product.occasionSlugs.includes("wedding") &&
        product.occasionSlugs.includes("new-baby"),
    );
    expect(both).toBeDefined();
    for (const slug of ["wedding", "new-baby"] as const) {
      await page.goto(`/en/occasions/${slug}`);
      expect(await cardSlugs(page)).toContain(both!.slug);
    }
  });

  test("switching language keeps the occasion", async ({ page }) => {
    await page.goto("/en/occasions/new-baby");
    await page.getByRole("link", { name: "Switch to Arabic" }).first().click();
    await expect(page).toHaveURL(/\/ar\/occasions\/new-baby$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("مولود جديد");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });

  test("unknown and malformed occasions are 404 pages", async ({ page }) => {
    for (const path of ["/en/occasions/birthday", "/en/occasions/Bad_Slug", "/ar/occasions/eid"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
  });

  test("occasion pages link to both languages for search engines", async ({ page }) => {
    await page.goto("/en/occasions/sympathy");
    await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute(
      "href",
      /\/ar\/occasions\/sympathy$/,
    );
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  });

  for (const path of ["/en/occasions", "/ar/occasions", "/en/occasions/graduation", "/ar/occasions/graduation"]) {
    test(`${path} has no serious accessibility issues`, async ({ page }) => {
      await page.goto(path);
      await expectNoSeriousA11yIssues(page);
    });
  }
});
