import { execSync } from "node:child_process";
import { devices, type Page } from "@playwright/test";
import { CATEGORY_SEEDS } from "../../prisma/seed-data/categories";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { expect, sql, test } from "./helpers/users";

// specs/004-product-catalog US1 (shop and categories) and US4 (sample data).

const CARD = '[data-slot="product-card-link"]';
const HOVER_PHOTO = '[data-slot="product-card-hover-photo"]';
const CATEGORY_NAMES = ["All", "Bouquets", "Single flowers", "Plants", "Gift boxes"];
const IN_ORDER = [...PRODUCT_SEEDS].sort((a, b) => a.position - b.position);

function categoryNav(page: Page) {
  return page.getByRole("navigation", { name: "Product categories" });
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("shop page (US1)", () => {
  test("lists every product with a photo, name, price, and link", async ({ page }) => {
    await page.goto("/en/shop");
    const cards = page.locator(CARD);
    await expect(cards).toHaveCount(PRODUCT_SEEDS.length);
    expect(PRODUCT_SEEDS.length).toBeGreaterThanOrEqual(12);

    for (const [index, product] of IN_ORDER.entries()) {
      const card = cards.nth(index);
      await expect(card).toHaveAttribute("href", `/en/products/${product.slug}`);
      await expect(card.getByRole("heading", { name: product.nameEn })).toBeVisible();
      await expect(card.getByRole("img", { name: product.images[0].altEn })).toBeVisible();
      await expect(card.locator('[data-slot="price"]')).toHaveText(/^\$\d+\.\d{2}$/);
    }
  });

  test("shows the categories in order, with All current", async ({ page }) => {
    await page.goto("/en/shop");
    const links = categoryNav(page).getByRole("link");
    await expect(links).toHaveText(CATEGORY_NAMES);
    await expect(links.first()).toHaveAttribute("aria-current", "page");
    await expect(categoryNav(page).locator('[aria-current="page"]')).toHaveCount(1);
  });

  test("a category has its own address, lists only its products, and survives a reload", async ({
    page,
  }) => {
    await page.goto("/en/shop");
    await categoryNav(page).getByRole("link", { name: "Plants" }).click();
    await expect(page).toHaveURL(/\/en\/shop\/plants$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Plants");

    const rows = await sql<{ name_en: string }>(
      "select p.name_en from products p join categories c on c.id = p.category_id where c.slug = $1 order by p.position",
      ["plants"],
    );
    const names = rows.map((row) => row.name_en);
    expect(names.length).toBeGreaterThanOrEqual(3);
    await expect(page.locator(`${CARD} h2`)).toHaveText(names);
    await expect(categoryNav(page).getByRole("link", { name: "Plants" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await page.reload();
    await expect(page.locator(`${CARD} h2`)).toHaveText(names);

    await categoryNav(page).getByRole("link", { name: "All" }).click();
    await expect(page).toHaveURL(/\/en\/shop$/);
    await expect(page.locator(CARD)).toHaveCount(PRODUCT_SEEDS.length);
  });

  test("every category page lists at least three products", async ({ page }) => {
    for (const category of CATEGORY_SEEDS) {
      await page.goto(`/en/shop/${category.slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(category.nameEn);
      expect(await page.locator(CARD).count()).toBeGreaterThanOrEqual(3);
    }
  });

  test("hover and keyboard focus show the second photo without moving the card", async ({ page }) => {
    await page.goto("/en/shop");
    const card = page.locator(CARD).first();
    const photo = card.locator(HOVER_PHOTO);
    // Bring the card fully into view first, so hovering doesn't scroll the page under it.
    await card.scrollIntoViewIfNeeded();
    const before = await card.boundingBox();
    await expect(photo).toHaveCSS("opacity", "0");

    await card.hover();
    await expect(photo).toHaveCSS("opacity", "1");
    expect(await card.boundingBox()).toEqual(before);

    await page.getByRole("heading", { level: 1 }).hover();
    await expect(photo).toHaveCSS("opacity", "0");

    // The filter column comes before the results, which open with the category tabs (redesign
    // 2026-11-25): Tab from the last filter field reaches the first tab, and from the last tab
    // the "Sort by" select (specs/010-product-extras), then the first card.
    await page.getByRole("complementary", { name: "Filters" }).getByLabel("Highest").focus();
    await page.keyboard.press("Tab");
    await expect(categoryNav(page).getByRole("link").first()).toBeFocused();
    await categoryNav(page).getByRole("link").last().focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("combobox", { name: "Sort by" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(card).toBeFocused();
    await expect(photo).toHaveCSS("opacity", "1");
    // The wishlist heart (specs/016-wishlist), then the card's own "Add to cart" button
    // (specs/006-shopping-cart R11) come right after its link.
    await page.keyboard.press("Tab");
    await expect(page.locator('[data-slot="product-card"]').first().locator('[data-slot="wishlist-heart-button"]')).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator('[data-slot="product-card"]').first().getByRole("button", { name: "Add to cart" })).toBeFocused();
  });

  test("on a touch device the second photo stays hidden and a tap opens the product", async ({
    browser,
    baseURL,
  }) => {
    const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
    const context = await browser.newContext({
      baseURL,
      viewport,
      userAgent,
      deviceScaleFactor,
      isMobile,
      hasTouch,
    });
    const page = await context.newPage();
    await page.goto("/en/shop");
    const card = page.locator(CARD).first();
    await expect(card.locator(HOVER_PHOTO)).toHaveCSS("display", "none");
    await expect(card.getByRole("link")).toHaveCount(0);
    await card.tap();
    await expect(page).toHaveURL(new RegExp(`/en/products/${IN_ORDER[0].slug}$`));
    await context.close();
  });

  test("with reduced motion the second photo has no transition", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/en/shop");
    const photo = page.locator(CARD).first().locator(HOVER_PHOTO);
    // The site-wide reduced-motion rule keeps colour and opacity in every property list, so the
    // card photo turns its transition off with a zero duration (globals.css).
    await expect(photo).toHaveCSS("transition-duration", "0s");
    await context.close();
  });

  test("works before JavaScript: grid, category links, and navigation", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/en/shop");
    await expect(page.locator(CARD)).toHaveCount(PRODUCT_SEEDS.length);
    await expect(categoryNav(page).getByRole("link")).toHaveText(CATEGORY_NAMES);
    await categoryNav(page).getByRole("link", { name: "Bouquets" }).click();
    await expect(page).toHaveURL(/\/en\/shop\/bouquets$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bouquets");
    await context.close();
  });

  test("the Arabic shop is right-to-left with Arabic names", async ({ page }) => {
    await page.goto("/ar/shop");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator(`${CARD} h2`)).toHaveText(IN_ORDER.map((product) => product.nameAr));
    await expect(page.getByRole("navigation", { name: "فئات المنتجات" }).getByRole("link")).toHaveText(
      ["الكل", ...CATEGORY_SEEDS.map((category) => category.nameAr)],
    );
  });

  for (const locale of ["en", "ar"]) {
    for (const width of [360, 1280]) {
      test(`/${locale}/shop has no horizontal scroll at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/${locale}/shop`);
        await expect(page.locator(CARD).first()).toBeVisible();
        await expectNoHorizontalScroll(page);
        await page.goto(`/${locale}/shop/gift-boxes`);
        await expectNoHorizontalScroll(page);
      });
    }
  }

  test("an unknown category is a translated 404", async ({ page }) => {
    const response = await page.goto("/en/shop/nothing");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  });
});

test.describe("sample data (US4)", () => {
  test("running the seed again changes nothing", async () => {
    test.setTimeout(120_000);
    const count = async () =>
      (
        await sql<{ categories: string; products: string; images: string }>(
          "select (select count(*) from categories) as categories, (select count(*) from products) as products, (select count(*) from product_images) as images",
        )
      )[0];
    const expected = {
      categories: String(CATEGORY_SEEDS.length),
      products: String(PRODUCT_SEEDS.length),
      images: String(PRODUCT_SEEDS.reduce((sum, product) => sum + product.images.length, 0)),
    };
    expect(await count()).toEqual(expected);
    execSync("npm run db:seed", { stdio: "pipe", env: process.env });
    expect(await count()).toEqual(expected);
  });
});
