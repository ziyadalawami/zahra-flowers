import type { Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts, signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { setStock } from "./helpers/cart";
import { expect, randomIp, sql, test } from "./helpers/users";

// specs/011-product-inventory US5 (FR-020–FR-022, tasks T048): staff see which products are low
// or out of stock on the overview and in the product list. Runs in the serial `catalog-mutating`
// project; it changes only products it creates. Expected counts come from SQL, so other products
// don't matter.

test.describe.configure({ mode: "serial", timeout: 120_000 });

const createdIds: string[] = [];
let out: { id: string; slug: string; nameEn: string };
let low: { id: string; slug: string; nameEn: string };
let plenty: { id: string; slug: string; nameEn: string };

test.beforeAll(async () => {
  out = await createTempProduct();
  low = await createTempProduct();
  plenty = await createTempProduct();
  createdIds.push(out.id, low.id, plenty.id);
  await setStock(out.id, 0);
  await setStock(low.id, 5);
  await setStock(plenty.id, 6);
});

test.afterAll(async () => {
  await deleteTempProducts(createdIds);
});

async function expectedCounts(): Promise<{ out: number; low: number }> {
  const [row] = await sql<{ out: string; low: string }>(
    "select count(*) filter (where stock = 0) as out, count(*) filter (where stock between 1 and 5) as low from products",
  );
  return { out: Number(row.out), low: Number(row.low) };
}

function row(page: Page, slug: string) {
  return page.locator(`table [data-slot="admin-product-row"][data-product-slug="${slug}"]`);
}

async function listedSlugs(page: Page): Promise<string[]> {
  return page
    .locator('table [data-slot="admin-product-row"]')
    .evaluateAll((rows) => rows.map((element) => element.getAttribute("data-product-slug") ?? ""));
}

test("the overview counts low and sold-out products and links to them (US5-1, FR-021)", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  const counts = await expectedCounts();
  await page.goto("/en/admin");
  const panel = page.locator('[data-slot="admin-stock-panel"]');
  await expect(panel.locator('[data-slot="admin-stock-out"]')).toHaveText(
    `${counts.out} ${counts.out === 1 ? "product" : "products"} out of stock`,
  );
  await expect(panel.locator('[data-slot="admin-stock-low"]')).toHaveText(
    `${counts.low} ${counts.low === 1 ? "product" : "products"} low on stock`,
  );
  await expectNoSeriousA11yIssues(page);
  await page.goto("/ar/admin");
  await expect(page.locator('[data-slot="admin-stock-panel"]')).toBeVisible();
  await expectNoSeriousA11yIssues(page);

  await page.goto("/en/admin");
  await panel.locator('[data-slot="admin-stock-out"]').click();
  await expect(page).toHaveURL(/\/en\/admin\/products\?stock=out$/);
  const outSlugs = await listedSlugs(page);
  expect(outSlugs).toHaveLength(counts.out);
  expect(outSlugs).toContain(out.slug);
  expect(outSlugs).not.toContain(low.slug);
});

test("the product list shows stock, level badges, and filters by level (US5-2, US5-3, FR-020, FR-022)", async ({
  page,
}) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin/products");
  await expect(row(page, out.slug).locator('[data-slot="admin-product-stock"]')).toHaveText("0");
  await expect(row(page, out.slug).locator('[data-slot="admin-stock-level"]')).toHaveText("Out of stock");
  await expect(row(page, low.slug).locator('[data-slot="admin-product-stock"]')).toHaveText("5");
  await expect(row(page, low.slug).locator('[data-slot="admin-stock-level"]')).toHaveText("Low stock");
  await expect(row(page, plenty.slug).locator('[data-slot="admin-stock-level"]')).toHaveCount(0);

  await page.goto("/en/admin/products?stock=low");
  const lowSlugs = await listedSlugs(page);
  expect(lowSlugs).toHaveLength((await expectedCounts()).low);
  expect(lowSlugs).toContain(low.slug);
  expect(lowSlugs).not.toContain(plenty.slug);
  await expect(page.locator("#product-stock")).toHaveValue("low");

  // Together with a name search.
  await page.goto(`/en/admin/products?stock=out&q=${encodeURIComponent(out.nameEn)}`);
  expect(await listedSlugs(page)).toEqual([out.slug]);
  await page.goto(`/en/admin/products?stock=low&q=${encodeURIComponent(out.nameEn)}`);
  expect(await listedSlugs(page)).toEqual([]);

  // An unknown value is ignored.
  await page.goto("/en/admin/products?stock=foo");
  await expect(page.locator("#product-stock")).toHaveValue("");
  expect(await listedSlugs(page)).toContain(plenty.slug);
  await expectNoSeriousA11yIssues(page);
});

test("the stock filter works without JavaScript", async ({ browser, baseURL }) => {
  const headers = { "X-Forwarded-For": randomIp() };
  const login = await browser.newContext({ baseURL, extraHTTPHeaders: headers });
  await signUpAdminAndLogIn(await login.newPage());
  const storageState = await login.storageState();
  await login.close();
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: headers, javaScriptEnabled: false, storageState });
  const page = await context.newPage();

  await page.goto("/ar/admin/products");
  await page.locator("#product-stock").selectOption("out");
  await page.locator('[data-slot="product-list-filters"] button[type="submit"]').click();
  await expect(page).toHaveURL(/stock=out/);
  expect(await listedSlugs(page)).toContain(out.slug);
  expect(await listedSlugs(page)).not.toContain(low.slug);
  await expect(row(page, out.slug).locator('[data-slot="admin-stock-level"]')).toHaveText("نفد من المخزون");
  await context.close();
});
