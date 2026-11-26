import { expectedTotalMinor, formatPrice } from "./helpers/cart";
import { waitForHydration } from "./helpers/checkout";
import { statusChanges } from "./helpers/orders";
import { countEmails, waitForEmail } from "./helpers/outbox";
import {
  chooseCard,
  customerOnReview,
  findPayment,
  LINES,
  makeOverdue,
  payOnFakeGateway,
  placeCardOrder,
  postFakeWebhook,
  postRawWebhook,
  runExpiry,
} from "./helpers/payments";
import { expect, sql, test } from "./helpers/users";

// specs/015-card-payments US1, US2, US4 with the fake gateway (PAYMENT_PROVIDER=fake).

test.describe.configure({ timeout: 120_000 });

const TOTAL = formatPrice(expectedTotalMinor(LINES.map(([slug, quantity]) => ({ slug, quantity }))));
const CASH_EN = /in cash/;

test.describe("US1 paying by card", () => {
  test("US1 the review page offers card or cash, cash first, with and without JavaScript", async ({ page, browser }) => {
    await customerOnReview(page);
    await waitForHydration(page);
    const form = page.locator('[data-slot="place-order"]');
    await expect(form.locator('input[name="paymentMethod"][value="CASH_ON_DELIVERY"]')).toBeChecked();
    await expect(form.locator('[data-slot="cod-confirm"]')).toBeVisible();
    await expect(form.locator('[data-slot="payment-card-note"]')).toBeHidden();
    await expect(form.getByRole("button", { name: "Place order", exact: true })).toBeVisible();

    await chooseCard(page);
    await expect(form.locator('[data-slot="payment-card-note"]')).toBeVisible();
    await expect(form.locator('[data-slot="payment-card-note"]')).toContainText(TOTAL);
    await expect(form.locator('[data-slot="payment-test-mode"]')).toContainText("Test mode");
    // A gift: the recipient pays nothing (FR-010).
    await expect(form.locator('[data-slot="payment-card-note"]')).toContainText("The recipient pays nothing on delivery");
    await expect(form.locator('[data-slot="cod-confirm"]')).toBeHidden();
    await expect(form.getByRole("button", { name: "Place order and pay" })).toBeVisible();

    const context = await browser.newContext({
      javaScriptEnabled: false,
      storageState: await page.context().storageState(),
      baseURL: new URL(page.url()).origin,
    });
    const noJs = await context.newPage();
    await noJs.goto("/en/checkout/review");
    const plain = noJs.locator('[data-slot="place-order"]');
    await expect(plain.locator('[data-slot="cod-confirm"]')).toBeVisible();
    await plain.locator('input[name="paymentMethod"][value="CARD"]').check();
    await expect(plain.locator('[data-slot="cod-confirm"]')).toBeHidden();
    await expect(plain.getByRole("button", { name: "Place order and pay" })).toBeVisible();
    await context.close();
  });

  test("US1 a paid card order says nothing is due on delivery and is emailed once", async ({ page }) => {
    const account = await customerOnReview(page);
    const started = Date.now();
    const { orderNumber } = await placeCardOrder(page);
    await expect(page.locator('[data-slot="test-gateway-amount"]')).toHaveText(TOTAL);
    // Nothing is emailed until the order is paid (clarification Q3).
    expect(await countEmails(account.email, "orderConfirmation", { after: started, orderNumber })).toBe(0);

    await payOnFakeGateway(page, "pay");
    await expect(page).toHaveURL(new RegExp(`/en/orders/${orderNumber}\\?payment=returned$`));
    await expect(page.locator('[data-slot="payment-notice"]')).toContainText("your payment was received");
    const section = page.locator('[data-slot="order-payment"]');
    await expect(section.locator('[data-slot="payment-status"]')).toHaveText("Paid");
    await expect(section.locator('[data-slot="payment-line"]')).toContainText("Nothing to pay on delivery");
    await expect(page.locator('[data-slot="order-confirmation"]')).not.toContainText(CASH_EN);
    await expect(section.locator('[data-slot="payment-actions"]')).toHaveCount(0);

    const payment = await findPayment(orderNumber);
    expect(payment.payment_method).toBe("CARD");
    expect(payment.payment_status).toBe("PAID");
    expect(payment.paid_at).not.toBeNull();
    expect(payment.payment_deadline).toBeNull();
    expect(payment.payment_reference).toMatch(/^fake_pi_/);
    expect(payment.attempts.map((attempt) => attempt.status)).toEqual(["SUCCEEDED"]);

    const email = await waitForEmail(account.email, "orderConfirmation", { after: started, orderNumber });
    expect(email.text).toContain("Paid online by card. Nothing to pay on delivery.");
    expect(email.text).not.toMatch(CASH_EN);
    // Reloading the return page sends nothing more.
    await page.reload();
    await page.waitForTimeout(1500);
    expect(await countEmails(account.email, "orderConfirmation", { after: started, orderNumber })).toBe(1);
  });

  test("US1 pressing Place order and pay twice gives one order and one open session", async ({ page }) => {
    const account = await customerOnReview(page);
    await waitForHydration(page);
    await chooseCard(page);
    await page.evaluate(() => {
      const form = document.querySelector<HTMLFormElement>('[data-slot="place-order"]');
      if (!form) throw new Error("No place-order form");
      form.requestSubmit();
      form.requestSubmit();
    });
    await expect(page).toHaveURL(/\/payments\/test-gateway\//);
    const orders = await sql<{ order_number: string }>(
      "select o.order_number from orders o join users u on u.id = o.user_id where u.email = $1",
      [account.email.toLowerCase()],
    );
    expect(orders).toHaveLength(1);
    const payment = await findPayment(orders[0].order_number);
    expect(payment.attempts.filter((attempt) => attempt.status === "OPEN")).toHaveLength(1);
  });

  test("US1 the Arabic flow gives an Arabic email and a right-to-left order page", async ({ page }) => {
    const account = await customerOnReview(page, { locale: "ar" });
    const started = Date.now();
    const { orderNumber } = await placeCardOrder(page, "ar");
    await payOnFakeGateway(page, "pay");
    await expect(page).toHaveURL(new RegExp(`/ar/orders/${orderNumber}\\?payment=returned$`));
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator('[data-slot="order-payment"] [data-slot="payment-status"]')).toHaveText("مدفوع");
    const email = await waitForEmail(account.email, "orderConfirmation", { after: started, orderNumber });
    expect(email.locale).toBe("ar");
    expect(email.text).toContain("دُفع إلكترونيًا بالبطاقة");
  });
});

test.describe("US2 when a payment doesn't go through", () => {
  test("US2 a declined card can be retried and paid", async ({ page }) => {
    await customerOnReview(page);
    const { orderNumber, sessionId } = await placeCardOrder(page);
    await payOnFakeGateway(page, "decline");
    await expect(page.locator('[data-slot="test-gateway-notice"]')).toContainText("Card declined");

    await page.goto(`/en/orders/${orderNumber}`);
    const section = page.locator('[data-slot="order-payment"]');
    await expect(section.locator('[data-slot="payment-status"]')).toHaveText("Payment failed");
    await expect(section.locator('[data-slot="payment-decline-reason"]')).toHaveText("Your card was declined.");
    await expect(section.locator('[data-slot="payment-line"]')).toContainText("Pay within");

    await section.locator('[data-slot="retry-payment-form"] button').click();
    await expect(page).toHaveURL(/\/payments\/test-gateway\/fake_cs_/);
    expect(page.url()).not.toContain(sessionId);
    await payOnFakeGateway(page, "pay");
    await expect(page.locator('[data-slot="order-payment"] [data-slot="payment-status"]')).toHaveText("Paid");

    const payment = await findPayment(orderNumber);
    expect(payment.payment_status).toBe("PAID");
    expect(payment.attempts.map((attempt) => attempt.status)).toEqual(["EXPIRED", "SUCCEEDED"]);
    expect(payment.attempts[0].failure_code).toBe("card_declined");
  });

  test("US2 cancelling on the payment page keeps the order unpaid", async ({ page }) => {
    await customerOnReview(page);
    const { orderNumber } = await placeCardOrder(page);
    await payOnFakeGateway(page, "cancel");
    await expect(page).toHaveURL(new RegExp(`/en/orders/${orderNumber}\\?payment=cancelled$`));
    await expect(page.locator('[data-slot="payment-notice"]')).toContainText("Payment not completed");
    await expect(page.locator('[data-slot="order-payment"] [data-slot="payment-status"]')).toHaveText("Waiting for payment");
    const payment = await findPayment(orderNumber);
    expect(payment.status).toBe("PENDING");
    expect(payment.payment_status).toBe("UNPAID");
    expect(payment.attempts.map((attempt) => attempt.status)).toEqual(["CANCELLED"]);
  });

  test("US2 switching to cash on delivery makes it a cash order", async ({ page }) => {
    const account = await customerOnReview(page);
    const { orderNumber } = await placeCardOrder(page);
    await payOnFakeGateway(page, "cancel");
    await expect(page).toHaveURL(/payment=cancelled$/);
    await waitForHydration(page);
    const started = Date.now();
    await page.locator('[data-slot="switch-to-cash-form"] button').click();
    const confirm = page.locator('[data-slot="switch-to-cash-confirm"]');
    await expect(confirm).toContainText(TOTAL);
    await confirm.locator('button[value="confirm"]').click();
    await expect(page).toHaveURL(new RegExp(`/en/orders/${orderNumber}\\?payment=switchedToCash$`));
    await expect(page.locator('[data-slot="payment-notice"]')).toContainText(`You'll pay ${TOTAL} in cash on delivery`);
    const section = page.locator('[data-slot="order-payment"]');
    await expect(section.locator('[data-slot="payment-method"]')).toHaveText("Cash on delivery");
    await expect(section.locator('[data-slot="payment-line"]')).toContainText(CASH_EN);
    await expect(section.locator('[data-slot="payment-actions"]')).toHaveCount(0);

    const payment = await findPayment(orderNumber);
    expect(payment.payment_method).toBe("CASH_ON_DELIVERY");
    expect(payment.payment_deadline).toBeNull();
    const email = await waitForEmail(account.email, "orderConfirmation", { after: started, orderNumber });
    expect(email.text).toMatch(CASH_EN);
  });

  test("US2 switching to cash works without JavaScript", async ({ page, browser }) => {
    await customerOnReview(page);
    const { orderNumber } = await placeCardOrder(page);
    const context = await browser.newContext({
      javaScriptEnabled: false,
      storageState: await page.context().storageState(),
      baseURL: new URL(page.url()).origin,
    });
    const noJs = await context.newPage();
    await noJs.goto(`/en/orders/${orderNumber}`);
    await noJs.locator('[data-slot="switch-to-cash-form"] button').click();
    await noJs.locator('[data-slot="switch-to-cash-confirm"] button[value="confirm"]').click();
    await expect(noJs).toHaveURL(/payment=switchedToCash$/);
    expect((await findPayment(orderNumber)).payment_method).toBe("CASH_ON_DELIVERY");
    await context.close();
  });

  test("US2 an unpaid order is cancelled when its time runs out", async ({ page, request }) => {
    const account = await customerOnReview(page);
    const { orderNumber } = await placeCardOrder(page);
    await page.goto(`/en/orders`);
    const row = page.locator('[data-slot="order-list"] li').filter({ hasText: orderNumber.slice(0, 4) });
    await expect(row.locator('[data-slot="payment-status"]')).toHaveText("Waiting for payment");
    await expect(row.locator('[data-slot="order-pay-now"]')).toBeVisible();

    expect(await runExpiry(request, null)).toBe(401);
    expect(await runExpiry(request, "wrong-secret-wrong-secret-wrong-secret")).toBe(401);

    await makeOverdue(orderNumber);
    const started = Date.now();
    expect(await runExpiry(request)).toBe(200);
    const payment = await findPayment(orderNumber);
    expect(payment.status).toBe("CANCELLED");
    expect(payment.stock_held).toBe(false);
    expect(payment.attempts.map((attempt) => attempt.status)).toEqual(["EXPIRED"]);
    expect(await statusChanges(orderNumber)).toEqual([{ from_status: "PENDING", to_status: "CANCELLED", actor: "SYSTEM" }]);
    await waitForEmail(account.email, "orderStatus", { after: started, orderNumber, status: "CANCELLED" });

    await page.goto(`/en/orders/${orderNumber}`);
    await expect(page.locator('[data-slot="order-confirmation"]')).toContainText(
      "Cancelled because the payment wasn't completed in time",
    );
  });

  test("US2 opening the order page cancels an overdue order without the cron", async ({ page }) => {
    await customerOnReview(page);
    const { orderNumber } = await placeCardOrder(page);
    await makeOverdue(orderNumber);
    await page.goto(`/en/orders/${orderNumber}`);
    await expect(page.locator('[data-slot="order-status"]')).toHaveText("Cancelled");
    expect((await findPayment(orderNumber)).status).toBe("CANCELLED");
  });

  test("US2 a repeated webhook pays once and a bad signature is refused", async ({ page, request }) => {
    const account = await customerOnReview(page);
    const started = Date.now();
    const { orderNumber } = await placeCardOrder(page);
    const before = await findPayment(orderNumber);
    const attempt = before.attempts[0];
    const event = {
      id: `fake_evt_dup_${attempt.id}`,
      type: "checkout.session.completed" as const,
      attemptId: attempt.id,
      orderId: before.id,
      sessionId: attempt.session_id ?? "",
      amountMinor: before.total_minor,
      currency: before.currency,
    };
    expect(await postFakeWebhook(request, event, { secret: "x".repeat(40) })).toBe(400);
    expect(await postFakeWebhook(request, event, { timestamp: Math.floor(Date.now() / 1000) - 600 })).toBe(400);
    // Unsigned, and signed but not an event (specs/020-roles-security-hardening FR-027, US4-5).
    expect(await postRawWebhook(request, JSON.stringify(event), { signed: false })).toBe(400);
    expect(await postRawWebhook(request, "{not json", { signed: true })).toBe(400);
    expect(await postRawWebhook(request, JSON.stringify({ id: "fake_evt_x", type: 42 }), { signed: true })).toBe(400);
    expect((await findPayment(orderNumber)).payment_status).toBe("UNPAID");

    expect(await postFakeWebhook(request, event)).toBe(200);
    expect(await postFakeWebhook(request, event)).toBe(200);
    expect(await postFakeWebhook(request, { ...event, id: undefined })).toBe(200);
    expect((await findPayment(orderNumber)).payment_status).toBe("PAID");
    await waitForEmail(account.email, "orderConfirmation", { after: started, orderNumber });
    await page.waitForTimeout(1500);
    expect(await countEmails(account.email, "orderConfirmation", { after: started, orderNumber })).toBe(1);
  });

  test("US2 a payment for a different amount is not applied", async ({ page, request }) => {
    await customerOnReview(page);
    const { orderNumber } = await placeCardOrder(page);
    const before = await findPayment(orderNumber);
    const attempt = before.attempts[0];
    const status = await postFakeWebhook(request, {
      type: "checkout.session.completed",
      attemptId: attempt.id,
      orderId: before.id,
      sessionId: attempt.session_id ?? "",
      amountMinor: before.total_minor - 100,
      currency: before.currency,
    });
    expect(status).toBe(200);
    expect((await findPayment(orderNumber)).payment_status).toBe("UNPAID");
  });
});

test.describe("US4 what the recipient pays", () => {
  test("US4 cash orders keep the cash sentence for the buyer", async ({ page }) => {
    await customerOnReview(page, { recipientIsBuyer: true });
    await page.locator('input[name="codConfirmed"]').check();
    await page.locator('[data-slot="place-order"] button[type="submit"]').click();
    await expect(page).toHaveURL(/\?placed=1$/);
    const section = page.locator('[data-slot="order-payment"]');
    await expect(section.locator('[data-slot="payment-method"]')).toHaveText("Cash on delivery");
    await expect(section.locator('[data-slot="payment-status"]')).toHaveText("Pay on delivery");
    await expect(section.locator('[data-slot="payment-line"]')).toContainText(`You pay ${TOTAL} in cash`);
  });

  test("US4 a paid gift never asks the recipient for cash", async ({ page }) => {
    await customerOnReview(page);
    const { orderNumber } = await placeCardOrder(page);
    await payOnFakeGateway(page, "pay");
    await expect(page).toHaveURL(new RegExp(`/orders/${orderNumber}`));
    await expect(page.locator('[data-slot="order-confirmation"]')).not.toContainText("The recipient pays");
  });
});
