import type { Browser, Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts, signUpAdminAndLogIn } from "./helpers/admin";
import { addFromProductPage, readStock, setStock } from "./helpers/cart";
import {
  continueToReview,
  customerWithCart,
  field,
  fillCheckoutDetails,
  findOrders,
  placeOrder,
  submitPlaceOrder,
  waitForHydration,
} from "./helpers/checkout";
import { expect, logIn, randomIp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/011-product-inventory US4 (FR-014–FR-019, SC-001, SC-002, research R3, R4, R7, tasks T040;
// quickstart 14–21): placing an order takes its units from stock, cancelling a pending order returns
// them, restoring takes them again, and a delivered order's units never come back. Runs in the
// serial `catalog-mutating` project; it changes only products it creates.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const createdIds: string[] = [];
let admin: Page;

test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  admin = await context.newPage();
  await signUpAdminAndLogIn(admin);
});

test.afterAll(async () => {
  await deleteTempProducts(createdIds);
  await admin.context().close();
});

async function tempProduct(stock: number) {
  const product = await createTempProduct();
  createdIds.push(product.id);
  await setStock(product.id, stock);
  return product;
}

/** Fills the details form and places the order; returns the order number. */
async function checkOut(page: Page): Promise<string> {
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  return placeOrder(page);
}

type StatusName = "Pending" | "Delivered" | "Cancelled";

/** Changes an order's status in the admin panel; returns the confirmation's stock sentence. */
async function changeStatus(orderNumber: string, to: StatusName): Promise<string | null> {
  await admin.goto(`/en/admin/orders/${orderNumber}`);
  await waitForHydration(admin);
  await admin.locator('[data-slot="order-status-form"]').getByRole("radio", { name: to }).check();
  await admin.getByRole("button", { name: "Change status" }).click();
  const confirm = admin.locator('[data-slot="order-status-confirm"]');
  await expect(confirm).toBeVisible();
  const note = confirm.locator('[data-slot="order-status-stock-note"]');
  const sentence = (await note.count()) > 0 ? await note.textContent() : null;
  await confirm.getByRole("button", { name: "Yes, change it" }).click();
  return sentence;
}

async function orderStatus(orderNumber: string): Promise<string> {
  const [row] = await sql<{ status: string }>("select status::text as status from orders where order_number = $1", [
    orderNumber,
  ]);
  return row.status;
}

/** Applies a signed stock change through the admin product form. */
async function adminChange(productId: string, change: string): Promise<void> {
  await admin.goto(`/en/admin/products/${productId}`);
  await admin.getByRole("textbox", { name: "Change stock by" }).fill(change);
  await admin.locator('[data-slot="product-form"]').getByRole("button", { name: "Save product" }).last().click();
  await expect(admin).toHaveURL(/\?saved=1$/);
}

async function readyToPlace(browser: Browser, baseURL: string | undefined, slug: string): Promise<Page> {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  await customerWithCart(page, [[slug, 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  return page;
}

test("placing an order takes its units from stock, once (US4-1, FR-014)", async ({ page }) => {
  const product = await tempProduct(5);
  await customerWithCart(page, [[product.slug, 2]]);
  await checkOut(page);
  expect(await readStock(product.id)).toBe(3);

  // A double submit places one order and takes the stock once.
  await addFromProductPage(page, product.slug, 1);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  await submitPlaceOrder(page, 2);
  await expect(page).toHaveURL(/\/orders\/[0-9A-Z]{8}\?placed=1$/);
  expect(await readStock(product.id)).toBe(2);
});

test("a shortage at Place order sends the customer to the cart and writes nothing (US4-2, FR-019)", async ({
  page,
}) => {
  const product = await tempProduct(5);
  const { email } = await customerWithCart(page, [[product.slug, 3]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);

  // Someone else buys most of it meanwhile.
  await setStock(product.id, 1);
  await page.locator('input[name="codConfirmed"]').check();
  await page.locator('[data-slot="place-order"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/cart\?notice=stockChanged$/);
  await expect(page.locator('[data-slot="cart-stock-changed"]')).toContainText("Some items sold out or ran low");
  expect(await findOrders(email)).toHaveLength(0);
  expect(await readStock(product.id)).toBe(1);

  // Fixing the line and checking out again returns to the kept details.
  await waitForHydration(page);
  await page.getByRole("button", { name: "Change to 1" }).click();
  await page.locator('[data-slot="cart-checkout"]').click();
  await expect(page).toHaveURL(/\/en\/checkout$/);
  await expect(field(page, "recipientName")).not.toHaveValue("");
});

test("ten customers on the last unit: exactly one order (SC-001)", async ({ browser, baseURL }) => {
  const product = await tempProduct(10);
  const pages: Page[] = [];
  for (let index = 0; index < 10; index += 1) {
    pages.push(await readyToPlace(browser, baseURL, product.slug));
  }
  await setStock(product.id, 1);

  await Promise.all(
    pages.map(async (page) => {
      await page.locator('input[name="codConfirmed"]').check();
      await page.locator('[data-slot="place-order"] button[type="submit"]').click();
    }),
  );
  await Promise.all(pages.map((page) => expect(page).toHaveURL(/\/(orders\/[0-9A-Z]{8}\?placed=1|cart\?notice=stockChanged)$/)));

  const placed = pages.filter((page) => /\/orders\//.test(page.url()));
  expect(placed).toHaveLength(1);
  expect(await readStock(product.id)).toBe(0);
  const [{ count }] = await sql<{ count: string }>("select count(*) from order_items where product_id = $1", [product.id]);
  expect(Number(count)).toBe(1);
  await Promise.all(pages.map((page) => page.context().close()));
});

test("cancelling returns stock, restoring takes it, and delivered orders don't restock (US4-3–US4-6, FR-016–FR-018)", async ({
  page,
}) => {
  const product = await tempProduct(5);
  await customerWithCart(page, [[product.slug, 2]]);
  const first = await checkOut(page);
  expect(await readStock(product.id)).toBe(3);

  expect(await changeStatus(first, "Cancelled")).toBe("The items will be returned to stock.");
  await expect(admin.getByText("The status is now Cancelled")).toBeVisible();
  expect(await readStock(product.id)).toBe(5);

  expect(await changeStatus(first, "Pending")).toBe("The items will be taken from stock again.");
  await expect(admin.getByText("The status is now Pending")).toBeVisible();
  expect(await readStock(product.id)).toBe(3);

  // Cancel again, then try to restore with too little stock: refused, nothing changes.
  await changeStatus(first, "Cancelled");
  await expect(admin.getByText("The status is now Cancelled")).toBeVisible();
  await setStock(product.id, 1);
  await changeStatus(first, "Pending");
  await expect(admin.getByText("There isn't enough stock to restore this order")).toContainText(product.nameEn);
  expect(await orderStatus(first)).toBe("CANCELLED");
  expect(await readStock(product.id)).toBe(1);

  // Delivered → Cancelled keeps the stock as it is, and so does going back to Pending.
  await setStock(product.id, 5);
  await addFromProductPage(page, product.slug, 2);
  const second = await checkOut(page);
  expect(await readStock(product.id)).toBe(3);
  await changeStatus(second, "Delivered");
  expect(await changeStatus(second, "Cancelled")).toBe(
    "The items won't be returned to stock, because this order was delivered.",
  );
  await expect(admin.getByText("The status is now Cancelled")).toBeVisible();
  expect(await readStock(product.id)).toBe(3);
  expect(await changeStatus(second, "Pending")).toBeNull();
  await expect(admin.getByText("The status is now Pending")).toBeVisible();
  expect(await readStock(product.id)).toBe(3);
});

test("an order whose product was deleted can still be cancelled (edge case)", async ({ page }) => {
  const product = await createTempProduct();
  await setStock(product.id, 5);
  await customerWithCart(page, [[product.slug, 1]]);
  const orderNumber = await checkOut(page);
  await deleteTempProducts([product.id]);
  await changeStatus(orderNumber, "Cancelled");
  await expect(admin.getByText("The status is now Cancelled")).toBeVisible();
  expect(await orderStatus(orderNumber)).toBe("CANCELLED");
});

test("stock always equals the start, plus admin changes, minus units held by orders (SC-002)", async ({ page }) => {
  const start = 10;
  const product = await tempProduct(start);
  let adminSum = 0;

  async function expectInvariant(): Promise<void> {
    const [{ held }] = await sql<{ held: string }>(
      `select coalesce(sum(oi.quantity), 0) as held from order_items oi join orders o on o.id = oi.order_id
        where oi.product_id = $1 and o.stock_held`,
      [product.id],
    );
    expect(await readStock(product.id)).toBe(start + adminSum - Number(held));
  }

  const { email } = await signUpAndVerify(page);
  await logIn(page, { email });

  await adminChange(product.id, "+5");
  adminSum += 5;
  await expectInvariant();

  await addFromProductPage(page, product.slug, 2);
  const first = await checkOut(page);
  await expectInvariant();

  await addFromProductPage(page, product.slug, 1);
  const second = await checkOut(page);
  await expectInvariant();

  await changeStatus(first, "Cancelled");
  await expect(admin.getByText("The status is now Cancelled")).toBeVisible();
  await expectInvariant();

  await changeStatus(second, "Delivered");
  await expect(admin.getByText("The status is now Delivered")).toBeVisible();
  await changeStatus(second, "Cancelled");
  await expect(admin.getByText("The status is now Cancelled")).toBeVisible();
  await expectInvariant();

  await changeStatus(first, "Pending");
  await expect(admin.getByText("The status is now Pending")).toBeVisible();
  await expectInvariant();

  await adminChange(product.id, "-1");
  adminSum -= 1;
  await expectInvariant();
  expect(await readStock(product.id)).toBe(start + 4 - 3);
});
