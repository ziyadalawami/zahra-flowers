import type { Browser, Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts, signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { readStock, setStock } from "./helpers/cart";
import {
  continueToReview,
  createOrdersFor,
  customerWithCart,
  fillCheckoutDetails,
  findOrders,
  placeOrder,
  waitForHydration,
} from "./helpers/checkout";
import { countSlotBookings } from "./helpers/delivery";
import { cancelAsCustomer, orderStatus, setOrderStatus, statusChanges } from "./helpers/orders";
import { expect, randomIp, test } from "./helpers/users";

// specs/013-order-tracking-cancel US3 (FR-012–FR-018, research R6): customers cancel their own
// Pending order in two steps; stock returns, the slot frees up, and every refusal is safe. Runs in
// the serial `catalog-mutating` project: it creates a temporary product to check stock.

test.describe.configure({ mode: "serial", timeout: 240_000 });

const createdIds: string[] = [];
let admin: Page;

test.beforeAll(async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  admin = await context.newPage();
  await signUpAdminAndLogIn(admin, "Admin Cancel");
});

test.afterAll(async () => {
  await deleteTempProducts(createdIds);
  await admin.context().close();
});

const reviewButton = (page: Page) => page.locator('[data-slot="cancel-order-form"] button[value="review"]');
const confirmPanel = (page: Page) => page.locator('[data-slot="cancel-order-confirm"]');

/** Opens the order page and asks to cancel; the confirmation appears. */
async function openConfirmation(page: Page, orderNumber: string, locale: "en" | "ar" = "en"): Promise<void> {
  await page.goto(`/${locale}/orders/${orderNumber}`);
  await reviewButton(page).click();
  await expect(confirmPanel(page)).toBeVisible();
}

/** Another window of the same customer (shared cookies, its own IP). */
async function secondWindow(page: Page, browser: Browser, path: string): Promise<Page> {
  const context = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    storageState: await page.context().storageState(),
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const second = await context.newPage();
  await second.goto(path);
  await waitForHydration(second);
  return second;
}

test("keep changes nothing; confirming cancels, returns stock and frees the slot (US3-1–US3-4, US3-8)", async ({
  page,
  browser,
}) => {
  const product = await createTempProduct();
  createdIds.push(product.id);
  await setStock(product.id, 5);
  const { email } = await customerWithCart(page, [[product.slug, 2]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);
  const orderNumber = await placeOrder(page);
  expect(await readStock(product.id)).toBe(3);
  const [order] = await findOrders(email);
  const slotKey = order.delivery_slot as "MORNING" | "AFTERNOON" | "EVENING";
  const bookedBefore = await countSlotBookings(order.delivery_date, slotKey);

  // Step one only asks, and the question takes focus.
  await page.goto(`/en/orders/${orderNumber}`);
  await waitForHydration(page);
  await reviewButton(page).click();
  const confirm = confirmPanel(page);
  await expect(confirm.getByRole("heading", { name: "Cancel this order?" })).toBeFocused();
  await expect(confirm).toContainText(`${orderNumber.slice(0, 4)}-${orderNumber.slice(4)}`);
  await expect(confirm).toContainText("Afternoon");
  await expectNoSeriousA11yIssues(page);

  // A second window keeps an open confirmation, to send the cancellation again later.
  const stale = await secondWindow(page, browser, `/en/orders/${orderNumber}`);
  await reviewButton(stale).click();
  await expect(confirmPanel(stale)).toBeVisible();

  await confirm.getByRole("button", { name: "Keep order" }).click();
  await expect(confirmPanel(page)).toHaveCount(0);
  await expect(reviewButton(page)).toBeVisible();
  expect(await orderStatus(orderNumber)).toBe("PENDING");
  expect(await readStock(product.id)).toBe(3);

  await reviewButton(page).click();
  await confirmPanel(page).getByRole("button", { name: "Yes, cancel order" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/orders/${orderNumber}\\?notice=cancelled$`));
  await expect(page.locator('[data-slot="order-notice"]')).toHaveText("Your order has been cancelled.");
  await expect(page.locator('[data-slot="order-confirmation"] [data-slot="order-status"]').first()).toHaveAttribute(
    "data-status",
    "CANCELLED",
  );
  const cancelledRow = page.locator('[data-slot="order-timeline"] li[data-state="cancelled"]');
  await expect(cancelledRow.locator('[data-slot="order-cancelled-by"]')).toHaveText("Cancelled by you");
  await expect(page.locator('[data-slot="cancel-order-form"]')).toHaveCount(0);

  expect(await orderStatus(orderNumber)).toBe("CANCELLED");
  expect(await readStock(product.id)).toBe(5);
  expect(await countSlotBookings(order.delivery_date, slotKey)).toBe(bookedBefore - 1);
  expect(await statusChanges(orderNumber)).toEqual([{ from_status: "PENDING", to_status: "CANCELLED", actor: "CUSTOMER" }]);

  // Sending it again (the stale window) cancels nothing twice.
  await confirmPanel(stale).getByRole("button", { name: "Yes, cancel order" }).click();
  await expect(stale).toHaveURL(new RegExp(`\\?notice=alreadyCancelled$`));
  await expect(stale.locator('[data-slot="order-notice"]')).toHaveText("This order is already cancelled.");
  expect(await readStock(product.id)).toBe(5);
  expect(await statusChanges(orderNumber)).toHaveLength(1);
  await stale.context().close();

  // The admin history says the customer did it.
  await admin.goto(`/en/admin/orders/${orderNumber}`);
  await expect(admin.locator('[data-slot="admin-order-history"]')).toContainText("by the customer");
});

test("once staff start preparing, cancelling is refused with the current status (US3-5, US3-6)", async ({ page }) => {
  const customer = await customerWithCart(page, []);
  const [first, second] = await createOrdersFor(customer.email, { pending: 2 });

  // A page opened before the change still shows the button: asking is refused.
  await page.goto(`/en/orders/${first}`);
  await waitForHydration(page);
  await setOrderStatus(admin, first, "Preparing");
  await reviewButton(page).click();
  await expect(page).toHaveURL(new RegExp(`/en/orders/${first}\\?notice=notCancellable$`));
  await expect(page.locator('[data-slot="order-notice"]')).toContainText("it's now Preparing");
  await expect(page.locator('[data-slot="cancel-order-form"]')).toHaveCount(0);

  // An open confirmation is refused too, and nothing changes.
  await openConfirmation(page, second);
  await setOrderStatus(admin, second, "Out for delivery");
  await confirmPanel(page).getByRole("button", { name: "Yes, cancel order" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/orders/${second}\\?notice=notCancellable$`));
  await expect(page.locator('[data-slot="order-notice"]')).toContainText("it's now Out for delivery");
  expect(await orderStatus(second)).toBe("OUT_FOR_DELIVERY");
  expect((await statusChanges(second)).map((change) => change.actor)).toEqual(["STAFF"]);
});

test("someone else's order looks unknown, and a logged-out confirm goes to login (US3-7, FR-015)", async ({
  page,
  browser,
  baseURL,
}) => {
  const owner = await customerWithCart(page, []);
  const [ownerOrder] = await createOrdersFor(owner.email, { pending: 1 });

  const otherContext = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const other = await otherContext.newPage();
  const otherCustomer = await customerWithCart(other, []);
  const [otherOrder] = await createOrdersFor(otherCustomer.email, { pending: 1 });

  // The other customer's own form, pointed at the owner's order number: step one, then confirm.
  await other.goto(`/en/orders/${otherOrder}`);
  await waitForHydration(other);
  await other.locator('[data-slot="cancel-order-form"] input[name="orderNumber"]').evaluate((input, value) => {
    (input as HTMLInputElement).value = value;
  }, ownerOrder);
  await reviewButton(other).click();
  await expect(other).toHaveURL(new RegExp(`/en/orders/${ownerOrder}$`));
  await expect(other.getByRole("heading", { name: "Page not found" })).toBeVisible();

  await openConfirmation(other, otherOrder);
  await confirmPanel(other).locator('input[name="orderNumber"]').evaluate((input, value) => {
    (input as HTMLInputElement).value = value;
  }, ownerOrder);
  await confirmPanel(other).getByRole("button", { name: "Yes, cancel order" }).click();
  await expect(other.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect(await orderStatus(ownerOrder)).toBe("PENDING");
  expect(await orderStatus(otherOrder)).toBe("PENDING");

  // Logged out while the confirmation is open: log in first, nothing changes.
  await openConfirmation(other, otherOrder);
  await otherContext.clearCookies();
  await confirmPanel(other).getByRole("button", { name: "Yes, cancel order" }).click();
  await expect(other).toHaveURL(
    new RegExp(`/en/login\\?next=${encodeURIComponent(`/en/orders/${otherOrder}`)}&reason=orders$`),
  );
  expect(await orderStatus(otherOrder)).toBe("PENDING");
  await otherContext.close();
});

test("cancelling works without JavaScript, in Arabic (US3, FR-025)", async ({ page, browser, baseURL }) => {
  const customer = await customerWithCart(page, [], "ar");
  const [keepNumber, cancelNumber] = await createOrdersFor(customer.email, { pending: 2 });
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const noJs = await context.newPage();

  await openConfirmation(noJs, keepNumber, "ar");
  await expect(confirmPanel(noJs)).toContainText("هل تريد إلغاء هذا الطلب؟");
  await confirmPanel(noJs).getByRole("button", { name: "الإبقاء على الطلب" }).click();
  await expect(reviewButton(noJs)).toBeVisible();
  expect(await orderStatus(keepNumber)).toBe("PENDING");

  await cancelAsCustomer(noJs, cancelNumber, "ar");
  await expect(noJs.locator('[data-slot="order-notice"]')).toHaveText("تم إلغاء طلبك.");
  await expect(noJs.locator('[data-slot="order-cancelled-by"]')).toHaveText("ألغيته أنت");
  expect(await orderStatus(cancelNumber)).toBe("CANCELLED");
  await context.close();

  // axe injects a script, so the Arabic confirmation is checked with JavaScript on.
  await openConfirmation(page, keepNumber, "ar");
  await expectNoSeriousA11yIssues(page);
});
