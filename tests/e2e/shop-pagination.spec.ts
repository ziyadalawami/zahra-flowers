import { expect, test, type Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import {
  createOrderWithLine,
  createTempProducts,
  deleteListingProducts,
  deleteOrders,
  refreshCatalogCache,
  type TempListingProduct,
} from "./helpers/listing";
import { ALL_SLUGS, cardSlugs } from "./helpers/shop";
import { randomIp, sql } from "./helpers/users";

// specs/010-product-extras US2 (pagination), FR-008 to FR-014, and "Most popular" (US1-5, FR-004).
// Runs in the serial `catalog-mutating` project: it adds 30 temporary products and some orders.

test.describe.configure({ mode: "serial" });

const CARDS = '[data-slot="shop-results"] [data-slot="product-card-link"]';
const PHONE = { width: 390, height: 844 };

let products: TempListingProduct[] = [];
/** Every slug the shop lists, in the store's order. */
let allSlugs: string[] = [];
const orders: string[] = [];

let admin: { page: Page; email: string; close: () => Promise<void> };

test.beforeAll(async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  const account = await signUpAdminAndLogIn(page);
  admin = { page, email: account.email, close: () => context.close() };
  // Distinct prices (higher than any sample product) keep the expected orders easy to read.
  products = await createTempProducts(30, { priceMinor: (index) => 900_000 + index * 100, occasionSlug: "wedding" });
  allSlugs = [...ALL_SLUGS, ...products.map((product) => product.slug)];
  await refreshCatalogCache(admin.page);
});

test.afterAll(async () => {
  test.setTimeout(120_000);
  await deleteOrders(orders);
  await deleteListingProducts(products);
  // Later specs must not see the deleted products in the cached catalog.
  await refreshCatalogCache(admin.page);
  await admin.close();
});

async function pageSlugs(page: Page): Promise<string[]> {
  await expect(page.locator(CARDS).first()).toBeVisible();
  return cardSlugs(page);
}

function pagination(page: Page) {
  return page.getByRole("navigation", { name: /^(Pages|الصفحات)$/ });
}

test("the shop shows 24 products a page with a summary and page links (US2-1)", async ({ page }) => {
  const total = allSlugs.length;
  await page.goto("/en/shop");
  await expect(page.locator(CARDS)).toHaveCount(24);
  await expect(page.locator('[data-slot="result-count"]')).toHaveText(`Showing 1–24 of ${total}`);
  const nav = pagination(page);
  await expect(nav.locator('[aria-current="page"]')).toContainText("1");
  await expect(nav.getByRole("link", { name: "Previous page" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Next page" })).toBeVisible();
  expect(await pageSlugs(page)).toEqual(allSlugs.slice(0, 24));
});

test("page 2 continues the list, starts at the results and is not indexed (US2-1, US2-5, FR-014)", async ({ page }) => {
  await page.goto("/en/shop");
  const first = await pageSlugs(page);
  await pagination(page).getByRole("link", { name: "Next page" }).click();
  await expect(page).toHaveURL(/\/en\/shop\?page=2#results$/);
  const second = await pageSlugs(page);
  expect(second.filter((slug) => first.includes(slug))).toEqual([]);
  // Every product appears exactly once across the pages (SC-002).
  expect([...first, ...second]).toEqual(allSlugs);
  await expect(page.locator('[data-slot="result-count"]')).toHaveText(`Showing 25–${allSlugs.length} of ${allSlugs.length}`);
  await expect(page.locator("#results")).toBeInViewport();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, ?follow/);
  // Page 1 names /en/shop as canonical too, and after an in-site move to page 2 Next can keep its
  // identical head tags beside the new ones (crawlers always load the page fresh). Each one must
  // point at the shop.
  const canonical = page.locator('link[rel="canonical"]');
  await expect(canonical.first()).toHaveAttribute("href", /\/en\/shop$/);
  await expect(page.locator('link[rel="canonical"]:not([href$="/en/shop"])')).toHaveCount(0);
  await expectNoSeriousA11yIssues(page);
});

test("a filter, sort or category change returns to page 1; paging keeps them (US2-3, FR-011)", async ({ page }) => {
  await page.goto("/en/shop?sort=price-desc&page=2");
  await expect(page.locator('[data-slot="listing-sort"] button[type="submit"]')).toBeHidden();
  await page.getByRole("combobox", { name: "Sort by" }).selectOption("price-asc");
  await expect(page).toHaveURL(/\/en\/shop\?sort=price-asc$/);

  await page.goto("/en/shop?sort=price-desc&page=2");
  await page.getByRole("complementary", { name: "Filters" }).getByLabel("Pink").check();
  await expect(page).toHaveURL(/\/en\/shop\?color=pink&sort=price-desc$/);
  // Every temporary product is pink, so there are still two pages; paging keeps the filter and sort.
  await pagination(page).getByRole("link", { name: "Next page" }).click();
  await expect(page).toHaveURL(/\/en\/shop\?color=pink&sort=price-desc&page=2#results$/);

  const categoryLink = page.getByRole("navigation", { name: "Product categories" }).getByRole("link").nth(1);
  await expect(categoryLink).not.toHaveAttribute("href", /page=/);
});

test("a page past the end redirects to the last page; an invalid page is page 1 (US2-4, FR-010)", async ({ page }) => {
  const response = await page.goto("/en/shop?sort=price-asc&page=999");
  expect(response?.request().redirectedFrom()?.url()).toMatch(/page=999/);
  await expect(page).toHaveURL(/\/en\/shop\?sort=price-asc&page=2$/);
  await page.goto("/en/shop?page=abc");
  await expect(page.locator('[data-slot="result-count"]')).toHaveText(`Showing 1–24 of ${allSlugs.length}`);
});

test("Arabic page links read right to left, with the site's Western digits (US2-6)", async ({ page }) => {
  await page.goto("/ar/shop?page=2");
  const nav = pagination(page);
  const previous = nav.getByRole("link", { name: "الصفحة السابقة" });
  await expect(previous).toBeVisible();
  await expect(nav.locator('[aria-current="page"]')).toContainText("الصفحة 2، الصفحة الحالية");
  // "Previous" sits on the start side: the right in Arabic.
  const previousBox = await previous.boundingBox();
  const pageOneBox = await nav.getByRole("link", { name: "الصفحة 1" }).boundingBox();
  expect(previousBox && pageOneBox && previousBox.x > pageOneBox.x).toBe(true);
  await expectNoSeriousA11yIssues(page);
});

test("the phone sheet counts every match, not one page (US2-8, FR-013)", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/en/shop");
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("dialog").getByLabel("Pink").check();
  const [{ count }] = await sql<{ count: string }>(
    "select count(*) from products where 'PINK' = any(colors)",
  );
  await expect(page.locator('[data-slot="filters-show"]')).toHaveText(`Show ${count} products`);
});

test("page links work without JavaScript (FR-012)", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/en/shop");
  await pagination(page).getByRole("link", { name: "Page 2" }).click();
  await expect(page).toHaveURL(/\/en\/shop\?page=2#results$/);
  await expect(page.locator(CARDS)).toHaveCount(allSlugs.length - 24);
  await context.close();
});

test("an occasion page paginates too", async ({ page }) => {
  const [{ count }] = await sql<{ count: string }>(
    "select count(*) from product_occasions po join occasions o on o.id = po.occasion_id where o.slug = 'wedding'",
  );
  await page.goto("/en/occasions/wedding?page=2");
  await expect(page.locator(CARDS)).toHaveCount(Number(count) - 24);
  await expect(page.locator('[data-slot="result-count"]')).toHaveText(`Showing 25–${count} of ${count}`);
});

test("most popular ranks by units in non-cancelled orders of the last 90 days (US1-5, FR-004)", async ({ page }) => {
  const [a, b, c, d] = products;
  // b: 5 units; c: 3 units; a: 2 units + a 91-day-old order of 9 that doesn't count;
  // d: 10 units in an order that gets cancelled below, so it ends with none.
  orders.push(await createOrderWithLine(admin.email, b.id, 5));
  orders.push(await createOrderWithLine(admin.email, c.id, 3));
  orders.push(await createOrderWithLine(admin.email, a.id, 2));
  orders.push(await createOrderWithLine(admin.email, a.id, 9, { daysAgo: 91 }));
  const cancelled = await createOrderWithLine(admin.email, d.id, 10);
  orders.push(cancelled);

  // Cancelling through the admin panel also expires the cached ranking (research R8).
  const panel = admin.page;
  await panel.goto(`/en/admin/orders/${cancelled}`);
  const form = panel.locator('[data-slot="order-status-form"]');
  await form.getByRole("radio", { name: "Cancelled" }).check();
  await form.getByRole("button", { name: "Change status" }).click();
  await panel.locator('[data-slot="order-status-confirm"]').getByRole("button", { name: "Yes, change it" }).click();
  await expect(panel.getByRole("status").filter({ hasText: "The status is now Cancelled" })).toBeVisible();

  const ranked: string[] = [];
  for (const target of [1, 2]) {
    await page.goto(`/en/shop?sort=popular${target > 1 ? `&page=${target}` : ""}`);
    ranked.push(...(await pageSlugs(page)));
  }
  // Only the temporary products' relative order is checked: earlier specs may have sales too.
  const mine = ranked.filter((slug) => products.some((product) => product.slug === slug));
  const unsold = products.filter((product) => ![a, b, c].includes(product)).map((product) => product.slug);
  expect(mine).toEqual([b.slug, c.slug, a.slug, ...unsold]);
});
