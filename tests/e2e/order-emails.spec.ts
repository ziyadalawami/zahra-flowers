import type { Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import {
  continueToReview,
  createOrdersFor,
  customerWithCart,
  fillCheckoutDetails,
  findOrders,
  placeOrder,
  submitPlaceOrder,
  waitForHydration,
} from "./helpers/checkout";
import { cancelAsCustomer, setOrderStatus } from "./helpers/orders";
import { countEmails, expectNoEmail, linkPath, waitForEmail } from "./helpers/outbox";
import { expect, failingEmail, logIn, randomIp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/014-order-emails US1–US3: the order confirmation and status emails, read from the `file`
// transport's outbox. Order emails are sent after the response (research R1), so every check waits
// for them. Runs in the parallel `chromium` project: fresh accounts, no catalog changes.

test.describe.configure({ timeout: 180_000 });

async function adminPage(page: Page): Promise<Page> {
  const context = await page.context().browser()!.newContext({
    baseURL: new URL(page.url()).origin,
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const admin = await context.newPage();
  await signUpAdminAndLogIn(admin, "Admin Mailer");
  return admin;
}

async function checkout(page: Page, locale: "en" | "ar", giftMessage = "Happy new home!"): Promise<void> {
  await page.goto(`/${locale}/checkout`);
  await fillCheckoutDetails(page, { giftMessage });
  await continueToReview(page, locale);
}

test.describe("order confirmation (US1)", () => {
  test("placing an order sends one confirmation in English with the order's details", async ({ page }) => {
    const account = await customerWithCart(page, [["sunset-tulips", 2]]);
    const before = Date.now() - 1000;
    await checkout(page, "en");
    const orderNumber = await placeOrder(page);

    const email = await waitForEmail(account.email, "orderConfirmation", { after: before, orderNumber });
    expect(email.locale).toBe("en");
    expect(email.subject).toContain(`${orderNumber.slice(0, 4)}-${orderNumber.slice(4)}`);
    expect(email.html).toContain('dir="ltr"');
    expect(email.text).toContain("Sunset Tulips");
    expect(email.text).toContain("Happy new home!");
    expect(linkPath(email)).toBe(`/en/orders/${orderNumber}`);
    await page.goto(linkPath(email));
    await expect(page.locator("h1")).toBeVisible();
    expect(await countEmails(account.email, "orderConfirmation", { after: before })).toBe(1);
  });

  test("an order placed from the Arabic site gets an Arabic, right-to-left confirmation", async ({ page }) => {
    const account = await customerWithCart(page, [["sunset-tulips", 1]], "ar");
    const before = Date.now() - 1000;
    await checkout(page, "ar", "مبروك!");
    const orderNumber = await placeOrder(page);

    const email = await waitForEmail(account.email, "orderConfirmation", { after: before, orderNumber });
    expect(email.locale).toBe("ar");
    expect(email.html).toContain('<html lang="ar" dir="rtl">');
    expect(email.text).toContain("مبروك!");
    expect(linkPath(email)).toBe(`/ar/orders/${orderNumber}`);
  });

  test("pressing Place order twice sends one confirmation (FR-001)", async ({ page }) => {
    const account = await customerWithCart(page, [["sunset-tulips", 1]]);
    const before = Date.now() - 1000;
    await checkout(page, "en");
    await waitForHydration(page);
    await submitPlaceOrder(page, 2);
    await expect(page).toHaveURL(/\/orders\//);
    expect(await findOrders(account.email)).toHaveLength(1);
    await waitForEmail(account.email, "orderConfirmation", { after: before });
    // Give a second email time to appear, if one were (wrongly) scheduled.
    await page.waitForTimeout(2000);
    expect(await countEmails(account.email, "orderConfirmation", { after: before })).toBe(1);
  });

  test("a failing email never blocks or slows placing the order (FR-020, SC-004, SC-006)", async ({ page }) => {
    const account = await customerWithCart(page, [["sunset-tulips", 1]]);
    // The session stays; only the address changes to one the transport refuses to send to.
    const failing = failingEmail();
    await sql("update users set email = $2 where email = $1", [account.email.toLowerCase(), failing]);
    await checkout(page, "en");
    await page.locator('input[name="codConfirmed"]').check();
    const started = Date.now();
    await page.locator('[data-slot="place-order"] button[type="submit"]').click();
    await expect(page).toHaveURL(/\/orders\/[0-9A-Z]{8}\?placed=1$/);
    // The failing send is never awaited; the precise comparison is quickstart scenario 12.
    expect(Date.now() - started).toBeLessThan(5000);
    expect(await findOrders(failing)).toHaveLength(1);
  });
});

test.describe("status emails (US2)", () => {
  test("staff changes email the customer once each, and an unticked box sends nothing", async ({ page }) => {
    const account = await signUpAndVerify(page);
    const [orderNumber] = await createOrdersFor(account.email, { pending: 1 });
    const admin = await adminPage(page);
    const before = Date.now() - 1000;

    await setOrderStatus(admin, orderNumber, "Preparing");
    await expect(admin.getByText("The customer was emailed.")).toBeVisible();
    const preparing = await waitForEmail(account.email, "orderStatus", { after: before, orderNumber, status: "PREPARING" });
    expect(preparing.subject).toContain("is being prepared");
    expect(linkPath(preparing)).toBe(`/en/orders/${orderNumber}`);

    await setOrderStatus(admin, orderNumber, "Out for delivery");
    const onItsWay = await waitForEmail(account.email, "orderStatus", { after: before, orderNumber, status: "OUT_FOR_DELIVERY" });
    expect(onItsWay.text).toContain("Test Recipient");

    const beforeSilent = Date.now();
    await setOrderStatus(admin, orderNumber, "Delivered", { notify: false });
    await expect(admin.getByText("No email was sent.")).toBeVisible();
    await expectNoEmail(account.email, "orderStatus", { after: beforeSilent, waitMs: 2000 });
    expect(await countEmails(account.email, "orderStatus", { after: before })).toBe(2);
  });

  test("an Arabic order gets Arabic status emails even when staff use the English panel (FR-009)", async ({ page }) => {
    const account = await signUpAndVerify(page);
    const [orderNumber] = await createOrdersFor(account.email, { pending: 1 });
    await sql("update orders set locale = 'ar' where order_number = $1", [orderNumber]);
    const admin = await adminPage(page);
    const before = Date.now() - 1000;

    await setOrderStatus(admin, orderNumber, "Preparing");
    const email = await waitForEmail(account.email, "orderStatus", { after: before, orderNumber });
    expect(email.locale).toBe("ar");
    expect(email.html).toContain('<html lang="ar" dir="rtl">');
    expect(linkPath(email)).toBe(`/ar/orders/${orderNumber}`);
  });

  test("a customer who cancels gets a 'you cancelled' email saying nothing is owed", async ({ page }) => {
    const account = await signUpAndVerify(page);
    await logIn(page, { email: account.email });
    const [orderNumber] = await createOrdersFor(account.email, { pending: 1 });
    const before = Date.now() - 1000;

    await cancelAsCustomer(page, orderNumber);
    const email = await waitForEmail(account.email, "orderStatus", { after: before, orderNumber, status: "CANCELLED" });
    expect(email.subject).toContain("You cancelled order");
    expect(email.text).toContain("Nothing is owed");
    expect(email.html).not.toContain("we're happy to help");
  });

  test("a store cancellation, a restore and a move back to Pending each get their own wording", async ({ page }) => {
    const account = await signUpAndVerify(page);
    const [cancelled, preparing] = await createOrdersFor(account.email, { pending: 2 });
    const admin = await adminPage(page);
    const before = Date.now() - 1000;

    await setOrderStatus(admin, cancelled, "Cancelled");
    const byStore = await waitForEmail(account.email, "orderStatus", { after: before, orderNumber: cancelled, status: "CANCELLED" });
    expect(byStore.subject).toContain("was cancelled");
    expect(byStore.html).toContain("/en/contact");
    expect(byStore.text).toContain("Contact us");
    expect(byStore.text).not.toContain("Admin Mailer");

    await setOrderStatus(admin, cancelled, "Pending");
    const reopened = await waitForEmail(account.email, "orderStatus", { after: before, orderNumber: cancelled, status: "PENDING" });
    expect(reopened.subject).toContain("is active again");

    await setOrderStatus(admin, preparing, "Preparing");
    await waitForEmail(account.email, "orderStatus", { after: before, orderNumber: preparing, status: "PREPARING" });
    await setOrderStatus(admin, preparing, "Pending");
    const backToPending = await waitForEmail(account.email, "orderStatus", { after: before, orderNumber: preparing, status: "PENDING" });
    expect(backToPending.subject).toContain("Update on your order");
    expect(backToPending.text).not.toContain("active again");
    expect(backToPending.text).not.toContain("cancelled");
  });

  test("a stale change sends nothing, and a failing email still shows success (FR-005, SC-006)", async ({ page }) => {
    const account = await signUpAndVerify(page);
    const [orderNumber] = await createOrdersFor(account.email, { pending: 1 });
    const admin = await adminPage(page);

    // Stale: the order changes between the review step and the confirmation.
    await admin.goto(`/en/admin/orders/${orderNumber}`);
    await waitForHydration(admin);
    await admin.locator('[data-slot="order-status-form"]').getByRole("radio", { name: "Preparing", exact: true }).check();
    await admin.getByRole("button", { name: "Change status" }).click();
    await expect(admin.locator('[data-slot="order-status-confirm"]')).toBeVisible();
    await sql("update orders set status = 'DELIVERED' where order_number = $1", [orderNumber]);
    const beforeStale = Date.now();
    await admin.getByRole("button", { name: "Yes, change it" }).click();
    await expect(admin.getByText(/Someone changed this order/)).toBeVisible();
    await expectNoEmail(account.email, "orderStatus", { after: beforeStale, waitMs: 2000 });

    // Failing send: the customer's address becomes one the transport refuses.
    await sql("update users set email = $2 where email = $1", [account.email.toLowerCase(), failingEmail()]);
    await sql("update orders set status = 'PENDING' where order_number = $1", [orderNumber]);
    await setOrderStatus(admin, orderNumber, "Preparing");
    await expect(admin.getByText("The customer was emailed.")).toBeVisible();
  });
});

test("the email logo mark is served as a plain static image (US3)", async ({ request }) => {
  const response = await request.get("/email/logo-mark.png");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
});
