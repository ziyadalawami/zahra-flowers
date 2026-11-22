import type { Browser, Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { createOrdersFor, waitForHydration } from "./helpers/checkout";
import { cancelAsCustomer, setOrderStatus } from "./helpers/orders";
import { customerOnReview, findPayment, payOnFakeGateway, placeCardOrder } from "./helpers/payments";
import { expect, randomIp, signUpAndVerify, test } from "./helpers/users";

// specs/015-card-payments US3: staff see payments, get warned about unpaid card orders, and
// record refunds made by hand.

test.describe.configure({ timeout: 150_000 });

async function adminPage(browser: Browser, page: Page): Promise<Page> {
  const context = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const admin = await context.newPage();
  await signUpAdminAndLogIn(admin);
  return admin;
}

/** Picks a status in the admin form and asks for confirmation; returns the confirm panel. */
async function reviewStatus(admin: Page, orderNumber: string, to: string) {
  await admin.goto(`/en/admin/orders/${orderNumber}`);
  await waitForHydration(admin);
  await admin.locator('[data-slot="order-status-form"]').getByRole("radio", { name: to, exact: true }).check();
  await admin.getByRole("button", { name: "Change status" }).click();
  const confirm = admin.locator('[data-slot="order-status-confirm"]');
  await expect(confirm).toBeVisible();
  return confirm;
}

test("US3 staff see a paid card order and record its refund by hand after cancelling", async ({ page, browser }) => {
  await customerOnReview(page);
  const { orderNumber } = await placeCardOrder(page);
  await payOnFakeGateway(page, "pay");
  await expect(page).toHaveURL(/payment=returned$/);

  const admin = await adminPage(browser, page);
  await admin.goto(`/en/admin/orders?payment=paid&q=${orderNumber}`);
  const row = admin.locator(`[data-slot="admin-order-row"][data-order-number="${orderNumber}"]`).last();
  await expect(row.locator('[data-slot="admin-order-payment"]')).toContainText("Card");
  await expect(row.locator('[data-slot="payment-status"]')).toHaveText("Paid");
  await admin.goto(`/en/admin/orders?payment=failed&q=${orderNumber}`);
  await expect(admin.locator(`[data-slot="admin-order-row"][data-order-number="${orderNumber}"]`)).toHaveCount(0);

  await admin.goto(`/en/admin/orders/${orderNumber}`);
  const panel = admin.locator('[data-slot="admin-order-payment-panel"]');
  await expect(panel.locator('[data-slot="payment-reference"]')).toContainText("fake_pi_");
  await expect(panel.locator('[data-slot="payment-attempts"]')).toContainText("Succeeded");

  await setOrderStatus(admin, orderNumber, "Cancelled", { notify: false });
  await expect(panel.locator('[data-slot="payment-refund-needed"]')).toBeVisible();
  expect((await findPayment(orderNumber)).refund_state).toBe("NEEDED");

  await admin.goto("/en/admin");
  await expect(admin.locator('[data-slot="admin-refunds-needed"]')).toBeVisible();

  await admin.goto(`/en/admin/orders/${orderNumber}`);
  await waitForHydration(admin);
  await panel.locator('[data-slot="mark-refunded-form"] button').click();
  await admin.locator('[data-slot="mark-refunded-confirm"] button[value="confirm"]').click();
  await expect(panel.locator('[data-slot="payment-refunded"]')).toContainText("Refunded by hand on");
  expect((await findPayment(orderNumber)).refund_state).toBe("REFUNDED");

  await page.goto(`/en/orders/${orderNumber}`);
  await expect(page.locator('[data-slot="order-payment"] [data-slot="payment-line"]')).toContainText("was refunded on");
  await admin.context().close();
});

test("US3 moving an unpaid card order on warns that it isn't paid", async ({ page, browser }) => {
  await customerOnReview(page);
  const { orderNumber } = await placeCardOrder(page);
  const admin = await adminPage(browser, page);
  const confirm = await reviewStatus(admin, orderNumber, "Preparing");
  await expect(confirm.locator('[data-slot="order-status-unpaid-card"]')).toContainText("hasn't been paid online");
  await admin.context().close();
});

test("US3 restoring a cancelled unpaid card order makes it cash on delivery", async ({ page, browser }) => {
  await customerOnReview(page);
  const { orderNumber } = await placeCardOrder(page);
  await cancelAsCustomer(page, orderNumber);
  expect((await findPayment(orderNumber)).refund_state).toBe("NONE");

  const admin = await adminPage(browser, page);
  const confirm = await reviewStatus(admin, orderNumber, "Pending");
  await expect(confirm.locator('[data-slot="order-status-restore-as-cash"]')).toContainText("cash-on-delivery order");
  await confirm.getByRole("button", { name: "Yes, change it" }).click();
  await expect(admin.getByText("The status is now Pending")).toBeVisible();

  const payment = await findPayment(orderNumber);
  expect(payment.status).toBe("PENDING");
  expect(payment.payment_method).toBe("CASH_ON_DELIVERY");
  expect(payment.payment_deadline).toBeNull();
  await admin.context().close();
});

test("US3 a cash order is paid exactly while it is delivered", async ({ page, browser }) => {
  const account = await signUpAndVerify(page);
  const [orderNumber] = await createOrdersFor(account.email, { pending: 1 });
  const admin = await adminPage(browser, page);

  await setOrderStatus(admin, orderNumber, "Delivered", { notify: false });
  let payment = await findPayment(orderNumber);
  expect(payment.payment_status).toBe("PAID");
  expect(payment.paid_at).not.toBeNull();

  await setOrderStatus(admin, orderNumber, "Out for delivery", { notify: false });
  payment = await findPayment(orderNumber);
  expect(payment.payment_status).toBe("UNPAID");
  expect(payment.paid_at).toBeNull();
  await admin.context().close();
});
