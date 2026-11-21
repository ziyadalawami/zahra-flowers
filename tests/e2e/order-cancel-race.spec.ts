import type { Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts, signUpAdminAndLogIn } from "./helpers/admin";
import { readStock, setStock } from "./helpers/cart";
import { continueToReview, customerWithCart, fillCheckoutDetails, placeOrder, waitForHydration } from "./helpers/checkout";
import { orderStatus, statusChanges } from "./helpers/orders";
import { expect, randomIp, test } from "./helpers/users";

// specs/013-order-tracking-cancel SC-002, SC-003, research R4: the customer confirms a cancellation
// at the same moment as staff confirm Pending → Preparing. Exactly one change happens, and stock
// matches it. Runs in the serial `catalog-mutating` project (temporary products).

test.describe.configure({ mode: "serial", timeout: 300_000 });

const createdIds: string[] = [];
let admin: Page;

test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  admin = await context.newPage();
  await signUpAdminAndLogIn(admin, "Admin Race");
});

test.afterAll(async () => {
  await deleteTempProducts(createdIds);
  await admin.context().close();
});

for (let round = 1; round <= 3; round += 1) {
  test(`customer cancel and staff change at the same moment: exactly one wins (round ${round})`, async ({ page }) => {
    const product = await createTempProduct();
    createdIds.push(product.id);
    await setStock(product.id, 5);
    await customerWithCart(page, [[product.slug, 2]]);
    await page.goto("/en/checkout");
    await fillCheckoutDetails(page);
    await continueToReview(page);
    const orderNumber = await placeOrder(page);
    expect(await readStock(product.id)).toBe(3);

    // Both sides stop one click before acting.
    await page.goto(`/en/orders/${orderNumber}`);
    await waitForHydration(page);
    await page.locator('[data-slot="cancel-order-form"] button[value="review"]').click();
    const customerConfirm = page.locator('[data-slot="cancel-order-confirm"]').getByRole("button", { name: "Yes, cancel order" });
    await expect(customerConfirm).toBeVisible();

    await admin.goto(`/en/admin/orders/${orderNumber}`);
    await waitForHydration(admin);
    await admin.locator('[data-slot="order-status-form"]').getByRole("radio", { name: "Preparing", exact: true }).check();
    await admin.getByRole("button", { name: "Change status" }).click();
    const adminConfirm = admin.locator('[data-slot="order-status-confirm"]').getByRole("button", { name: "Yes, change it" });
    await expect(adminConfirm).toBeVisible();

    await Promise.all([customerConfirm.click(), adminConfirm.click()]);
    await expect(page).toHaveURL(new RegExp(`/en/orders/${orderNumber}\\?notice=(cancelled|notCancellable)$`));
    await expect(admin.getByRole("status").filter({ hasText: /The status is now Preparing|Someone changed this order/ })).toBeVisible();

    const changes = await statusChanges(orderNumber);
    expect(changes).toHaveLength(1);
    const status = await orderStatus(orderNumber);
    if (status === "CANCELLED") {
      expect(changes[0]).toEqual({ from_status: "PENDING", to_status: "CANCELLED", actor: "CUSTOMER" });
      expect(page.url()).toMatch(/notice=cancelled$/);
      await expect(admin.getByText("Someone changed this order while you were looking: it is now Cancelled")).toBeVisible();
      expect(await readStock(product.id)).toBe(5);
    } else {
      expect(status).toBe("PREPARING");
      expect(changes[0]).toEqual({ from_status: "PENDING", to_status: "PREPARING", actor: "STAFF" });
      expect(page.url()).toMatch(/notice=notCancellable$/);
      await expect(admin.getByText("The status is now Preparing")).toBeVisible();
      expect(await readStock(product.id)).toBe(3);
    }
  });
}
