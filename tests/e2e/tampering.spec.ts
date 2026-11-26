import type { Browser, Page } from "@playwright/test";
import { fillAddressForm, SAMPLE_ADDRESS } from "./helpers/account";
import { continueToReview, createOrdersFor, customerWithCart, fillCheckoutDetails, findOrders } from "./helpers/checkout";
import { captureForm, noJsForm, replayForm } from "./helpers/replay";
import { insertReviewer } from "./helpers/reviews";
import { expect, logIn, randomIp, signUpAndVerify, sql, test, uniqueEmail } from "./helpers/users";

// specs/020-roles-security-hardening US4-2, US1-6 (FR-023, FR-002), research R5,
// contracts/input-entry-points.md "Tampering tests". Real forms are sent with extra or changed
// fields the server owns; the result must be exactly what the form alone would give.

test.describe.configure({ timeout: 180_000 });

/** A JavaScript-off window logged in as the same customer as `page`. */
async function noJsTwin(browser: Browser, page: Page, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  return context.newPage();
}

test("prices, fees and discounts sent with an order are ignored (FR-023)", async ({ page, browser, baseURL }) => {
  const { email } = await customerWithCart(page, [["sunset-tulips", 2]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page);
  await continueToReview(page);

  const twin = await noJsTwin(browser, page, baseURL);
  await twin.goto("/en/checkout/review");
  const form = twin.locator('[data-slot="place-order"]');
  await form.locator('input[name="codConfirmed"]').check();
  const captured = await captureForm(form, form.locator('button[type="submit"]').last());
  const response = await replayForm(twin.request, captured, {
    extra: { priceMinor: "1", unitPriceMinor: "1", totalMinor: "1", subtotalMinor: "1", deliveryFeeMinor: "0", discountMinor: "99999" },
  });
  expect(response.status()).toBeLessThan(500);

  const [order] = await findOrders(email);
  expect(order, "the order was placed").toBeTruthy();
  const [money] = await sql<{ total: number; subtotal: number; fee: number; discount: number; lines: string; catalog: string; settingsFee: number }>(
    `select o.total_minor as total, o.subtotal_minor as subtotal, o.delivery_fee_minor as fee, o.discount_minor as discount,
            (select sum(i.unit_price_minor * i.quantity) from order_items i where i.order_id = o.id)::text as lines,
            (select sum(p.price_minor * i.quantity) from order_items i join products p on p.id = i.product_id where i.order_id = o.id)::text as catalog,
            (select fee_minor from delivery_settings where id = 1) as "settingsFee"
       from orders o where o.order_number = $1`,
    [order.order_number],
  );
  expect(money.discount).toBe(0);
  expect(String(money.subtotal)).toBe(money.lines);
  expect(money.lines).toBe(money.catalog);
  expect(money.fee).toBe(money.settingsFee);
  expect(money.total).toBe(money.subtotal + money.fee - money.discount);
  await twin.context().close();
});

test("sign-up can't make an admin or a verified account (FR-002, US1-6)", async ({ browser, baseURL }) => {
  const { page, form } = await noJsForm(browser, { baseURL, path: "/en/signup", ip: randomIp() });
  const email = uniqueEmail("tamper-signup");
  await replayForm(page.request, form, {
    extra: { name: "Mona", email, password: "flowers-123", isAdmin: "true", role: "admin", emailVerified: "true" },
  });
  const [user] = await sql<{ is_admin: boolean; email_verified: boolean }>(
    "select is_admin, email_verified from users where email = $1",
    [email],
  );
  expect(user).toEqual({ is_admin: false, email_verified: false });
  await page.context().close();
});

test("the profile form can't change the role or the email (FR-002, FR-023)", async ({ page, browser, baseURL }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const twin = await noJsTwin(browser, page, baseURL);
  await twin.goto("/en/account");
  const form = twin.locator("form", { has: twin.locator('input[name="phone"]') }).first();
  await replayForm(twin.request, await captureForm(form, form.locator('button[type="submit"]').last()), {
    overrides: { name: "Mona Changed" },
    extra: { isAdmin: "true", role: "admin", email: uniqueEmail("taken-over"), emailVerified: "false" },
  });
  const [user] = await sql<{ name: string; is_admin: boolean; email: string; email_verified: boolean }>(
    "select name, is_admin, email, email_verified from users where email = $1",
    [account.email.toLowerCase()],
  );
  expect(user).toEqual({ name: "Mona Changed", is_admin: false, email: account.email.toLowerCase(), email_verified: true });
  await twin.context().close();
});

test("a new address always belongs to the logged-in customer (FR-023)", async ({ page, browser, baseURL }) => {
  const other = await insertReviewer("Other");
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const twin = await noJsTwin(browser, page, baseURL);
  await twin.goto("/en/account/addresses/new");
  await fillAddressForm(twin, SAMPLE_ADDRESS);
  const form = twin.locator("form", { has: twin.locator('input[name="recipientName"]') }).first();
  const [otherUser] = await sql<{ id: string }>("select id from users where email = $1", [other.email]);
  await replayForm(twin.request, await captureForm(form, form.locator('button[type="submit"]').last()), {
    extra: { userId: otherUser.id, user_id: otherUser.id },
  });

  const owners = await sql<{ email: string }>(
    "select u.email from saved_addresses a join users u on u.id = a.user_id where u.email in ($1, $2)",
    [account.email.toLowerCase(), other.email],
  );
  expect(owners.map((row) => row.email)).toEqual([account.email.toLowerCase()]);
  await twin.context().close();
});

test("cancelling can't set any other status or mark the order paid (FR-023)", async ({ page, browser, baseURL }) => {
  const account = await signUpAndVerify(page);
  const [orderNumber] = await createOrdersFor(account.email, { pending: 1 });
  await logIn(page, { email: account.email });
  const twin = await noJsTwin(browser, page, baseURL);
  await twin.goto(`/en/orders/${orderNumber}`);
  await twin.locator('[data-slot="cancel-order-form"] button[value="review"]').click();
  const confirm = twin.locator('[data-slot="cancel-order-confirm"] button[value="confirm"]');
  await expect(confirm).toBeVisible();
  const captured = await captureForm(twin.locator('[data-slot="cancel-order-confirm"]'), confirm);
  await replayForm(twin.request, captured, { extra: { status: "DELIVERED", paymentStatus: "PAID", refundState: "REFUNDED" } });

  const [order] = await sql<{ status: string; payment_status: string; refund_state: string }>(
    "select status::text as status, payment_status::text as payment_status, refund_state::text as refund_state from orders where order_number = $1",
    [orderNumber],
  );
  expect(order).toEqual({ status: "CANCELLED", payment_status: "UNPAID", refund_state: "NONE" });
  await twin.context().close();
});
