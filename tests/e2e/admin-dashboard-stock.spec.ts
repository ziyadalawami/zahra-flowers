import { createTempProduct, deleteTempProducts, signUpAdminAndLogIn } from "./helpers/admin";
import { setStock } from "./helpers/cart";
import { expect, sql, test } from "./helpers/users";

// specs/022-admin-dashboard US5 (FR-016, tasks T031): the dashboard's stock alerts. Runs in the
// serial `catalog-mutating` project, because it creates products other specs' listings would see.
// Other products may be low or out of stock too, so the expected rows come from the same SQL
// order the page uses (stock, then catalog position, 10 at most), never from presence alone.
//
// The empty state ("Stock is fine") would need every product above the low-stock level, which
// would disturb the seed data, so it is checked on /style-guide (tasks T035) instead.

test.describe.configure({ mode: "serial", timeout: 120_000 });

const createdIds: string[] = [];
let out: { id: string };
let low: { id: string };
let plenty: { id: string };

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

async function expectedAlertIds(): Promise<string[]> {
  const rows = await sql<{ id: string }>(
    "select id from products where stock <= 5 order by stock asc, position asc limit 10",
  );
  return rows.map((row) => row.id);
}

async function expectedTotals(): Promise<{ out: number; low: number }> {
  const [row] = await sql<{ out: string; low: string }>(
    "select count(*) filter (where stock = 0) as out, count(*) filter (where stock between 1 and 5) as low from products",
  );
  return { out: Number(row.out), low: Number(row.low) };
}

test("stock alerts list products out of stock first, then lowest stock, whatever the period (US5-3, US5-4)", async ({
  page,
}) => {
  await signUpAdminAndLogIn(page);
  const expected = await expectedAlertIds();
  const rows = page.locator('[data-slot="dashboard-stock-alert"]');

  for (const address of [
    "/en/admin",
    "/en/admin?range=today",
    "/en/admin?range=custom&from=2010-01-01&to=2010-01-31",
  ]) {
    await page.goto(address);
    await expect(rows, address).toHaveCount(expected.length);
    const shown = await rows.evaluateAll((items) => items.map((item) => item.getAttribute("data-product-id")));
    expect(shown, address).toEqual(expected);
  }

  // The stock-6 product is never an alert; the stock-0 one comes before the stock-5 one.
  const shown = await rows.evaluateAll((items) => items.map((item) => item.getAttribute("data-product-id")));
  expect(shown).not.toContain(plenty.id);
  if (shown.includes(out.id) && shown.includes(low.id)) {
    expect(shown.indexOf(out.id)).toBeLessThan(shown.indexOf(low.id));
  }

  // Each alert opens its product's admin page.
  const first = rows.first();
  const firstId = await first.getAttribute("data-product-id");
  await first.locator("a").click();
  await expect(page).toHaveURL(new RegExp(`/en/admin/products/${firstId}$`));
});

test("more than 10 alerts show the 10 most urgent and the totals lead to the full lists (US5-6)", async ({ page }) => {
  // Enough low products that there are more than 10 alerts whatever the seed data holds.
  for (let index = 0; index < 11; index += 1) {
    const product = await createTempProduct();
    createdIds.push(product.id);
    await setStock(product.id, 1);
  }
  await signUpAdminAndLogIn(page);
  const totals = await expectedTotals();
  expect(totals.out + totals.low).toBeGreaterThan(10);

  await page.goto("/en/admin");
  const panel = page.locator('[data-slot="admin-stock-panel"]');
  await expect(panel.locator('[data-slot="dashboard-stock-alert"]')).toHaveCount(10);
  const shown = await panel
    .locator('[data-slot="dashboard-stock-alert"]')
    .evaluateAll((items) => items.map((item) => item.getAttribute("data-product-id")));
  expect(shown).toEqual(await expectedAlertIds());

  await expect(panel.locator('[data-slot="admin-stock-low"]')).toHaveText(
    `${totals.low} ${totals.low === 1 ? "product" : "products"} low on stock`,
  );
  await panel.locator('[data-slot="admin-stock-low"]').click();
  await expect(page).toHaveURL(/\/en\/admin\/products\?stock=low$/);
});
