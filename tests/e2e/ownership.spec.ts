import type { Browser, Locator, Page } from "@playwright/test";
import { createTempProduct, deleteTempProducts } from "./helpers/admin";
import { insertAddresses } from "./helpers/account";
import { addFromProductPage, cartCount } from "./helpers/cart";
import { createOrdersFor } from "./helpers/checkout";
import { captureForm, replayForm, type CapturedForm } from "./helpers/replay";
import { insertReview, insertReviewer } from "./helpers/reviews";
import { insertSaved } from "./helpers/wishlist";
import { expect, logIn, randomIp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/020-roles-security-hardening US2 (FR-009–FR-013, SC-002), research R2,
// contracts/input-entry-points.md. Customer A uses customer B's identifiers everywhere: every
// answer must look like "not found" and B's rows must not change.

test.describe.configure({ timeout: 180_000 });

type Customer = { email: string; id: string };

async function idOf(email: string): Promise<string> {
  const [row] = await sql<{ id: string }>("select id from users where email = $1", [email.toLowerCase()]);
  return row.id;
}

/** Every row B owns, as JSON text, so any change shows. */
async function snapshotOf(customer: Customer): Promise<string> {
  const tables = ["orders", "saved_addresses", "reviews", "wishlist_items"];
  const parts: string[] = [];
  for (const table of tables) {
    const rows = await sql<{ snapshot: string }>(
      `select coalesce(string_agg(to_jsonb(t)::text, ',' order by t.id), '') as snapshot from ${table} t where t.user_id = $1`,
      [customer.id],
    );
    parts.push(`${table}:${rows[0].snapshot}`);
  }
  return parts.join("\n");
}

/** A no-JavaScript window logged in as the same customer as `page`. */
async function noJsTwin(browser: Browser, page: Page, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  return context.newPage();
}

/** Makes an order an unpaid card order that may still be paid (so the payment forms show). */
async function makePayableCardOrder(orderNumber: string): Promise<void> {
  await sql(
    `update orders set payment_method = 'CARD', payment_status = 'UNPAID',
            payment_deadline = now() + interval '30 minutes' where order_number = $1`,
    [orderNumber],
  );
}

async function replayAs(page: Page, captured: CapturedForm, overrides: Record<string, string>): Promise<void> {
  const response = await replayForm(page.request, captured, { overrides });
  expect(response.status(), "refused without a server error").toBeLessThan(500);
}

/** Opens the review step of a two-step form and returns the confirm form captured with its button. */
async function confirmStep(page: Page, reviewButton: Locator, confirmButton: Locator): Promise<CapturedForm> {
  await reviewButton.click();
  await expect(confirmButton).toBeVisible();
  return captureForm(confirmButton.locator("xpath=ancestor::form[1]"), confirmButton);
}

test("customer A can't see or change customer B's data (US2-1…US2-5)", async ({ page, browser, baseURL }) => {
  const productA = await createTempProduct();
  const productB = await createTempProduct();
  try {
    // B never logs in: a verified account with an order, addresses, a wishlist item and a published review.
    const bEmail = (await insertReviewer("Bader")).email;
    const b: Customer = { email: bEmail, id: await idOf(bEmail) };
    const [bOrder] = await createOrdersFor(b.email, { pending: 1 });
    await makePayableCardOrder(bOrder);
    const bAddresses = await insertAddresses(b.email, 2);
    await insertSaved(b.email, [productB.slug]);
    const bReview = await insertReview({
      email: b.email,
      productId: productB.id,
      rating: 5,
      body: "Bader's private-looking words about the tulips.",
      status: "PUBLISHED",
    });

    // A has the same kinds of records, so A's own forms exist to capture.
    const aAccount = await signUpAndVerify(page, { name: "Amal" });
    const a: Customer = { email: aAccount.email, id: await idOf(aAccount.email) };
    const [aOrder] = await createOrdersFor(a.email, { pending: 1 });
    await makePayableCardOrder(aOrder);
    const aAddresses = await insertAddresses(a.email, 2);
    const aReview = await insertReview({ email: a.email, productId: productA.id, rating: 4, body: "Amal liked these a lot." });
    await logIn(page, { email: a.email });
    const noJs = await noJsTwin(browser, page, baseURL);

    const before = await snapshotOf(b);
    const missingOrder = "Z".repeat(bOrder.length);

    // Order page: B's number looks exactly like a number that doesn't exist (US2-1).
    const own = await page.request.get(`/en/orders/${bOrder}`);
    const missing = await page.request.get(`/en/orders/${missingOrder}`);
    expect(own.status()).toBe(missing.status());
    await page.goto(`/en/orders/${bOrder}`);
    const bHeading = await page.getByRole("heading", { level: 1 }).textContent();
    await page.goto(`/en/orders/${missingOrder}`);
    expect(await page.getByRole("heading", { level: 1 }).textContent()).toBe(bHeading);
    await expect(page.locator("body")).not.toContainText(bOrder);

    // Cancel, retry payment and switch to cash with B's order number (US2-2).
    await noJs.goto(`/en/orders/${aOrder}`);
    const cancel = await confirmStep(
      noJs,
      noJs.locator('[data-slot="cancel-order-form"] button[value="review"]'),
      noJs.locator('[data-slot="cancel-order-confirm"] button[value="confirm"]'),
    );
    await replayAs(noJs, cancel, { orderNumber: bOrder });

    await noJs.goto(`/en/orders/${aOrder}`);
    const retryForm = noJs.locator('[data-slot="retry-payment-form"]');
    await replayAs(noJs, await captureForm(retryForm, retryForm.locator('button[type="submit"]').first()), {
      orderNumber: bOrder,
    });

    await noJs.goto(`/en/orders/${aOrder}`);
    const toCash = await confirmStep(
      noJs,
      noJs.locator('form:not([data-slot="cancel-order-form"]):not([data-slot="retry-payment-form"]) button[value="review"]').last(),
      noJs.locator('[data-slot="switch-to-cash-confirm"] button[value="confirm"]'),
    );
    await replayAs(noJs, toCash, { orderNumber: bOrder });

    // Saved addresses: B's address page looks missing; edit, set-default and delete are refused (US2-3).
    const bAddressPage = await page.request.get(`/en/account/addresses/${bAddresses[1]}`);
    const noAddressPage = await page.request.get("/en/account/addresses/ce2e00000000000000000000");
    expect(bAddressPage.status()).toBe(noAddressPage.status());

    await noJs.goto(`/en/account/addresses/${aAddresses[0]}`);
    const editForm = noJs.locator("form", { has: noJs.locator(`input[name="addressId"][value="${aAddresses[0]}"]`) }).first();
    await replayAs(noJs, await captureForm(editForm, editForm.locator('button[type="submit"]').last()), {
      addressId: bAddresses[0],
    });

    await noJs.goto("/en/account");
    const setDefault = noJs
      .locator(`form:has(input[name="addressId"][value="${aAddresses[1]}"]):not(:has([name="intent"]))`)
      .first();
    await replayAs(noJs, await captureForm(setDefault, setDefault.locator('button[type="submit"]')), {
      addressId: bAddresses[1],
    });

    await noJs.goto("/en/account");
    const deleteAddress = await confirmStep(
      noJs,
      noJs.locator(`form:has(input[name="addressId"][value="${aAddresses[1]}"]) button[name="intent"][value="review"]`),
      noJs.locator('[data-slot="delete-confirm"] button[name="intent"][value="confirm"]'),
    );
    await replayAs(noJs, deleteAddress, { addressId: bAddresses[1] });

    // Reviews: delete with B's review id is refused; the status route answers only for A (US2-5).
    await noJs.goto("/en/reviews");
    const deleteReview = await confirmStep(
      noJs,
      noJs.locator(`[data-slot="delete-review-form"]:has(input[value="${aReview.id}"]) button[type="submit"]`),
      noJs.locator('[data-slot="delete-review-confirm"] button[type="submit"]').last(),
    );
    await replayAs(noJs, deleteReview, { reviewId: bReview.id });
    const status = await page.request.get(`/api/reviews/status?product=${productB.slug}`);
    const statusText = await status.text();
    expect(statusText).not.toContain(bReview.id);
    expect(statusText).not.toContain("Bader's private-looking words");

    // Wishlist: A's list never contains B's item (US2-4).
    const wishlist = await page.request.get("/api/wishlist");
    expect(await wishlist.json()).toEqual({ slugs: [] });
    await page.goto("/en/wishlist");
    await expect(page.locator("main")).not.toContainText(productB.nameEn);

    // B's public review shows the display name only, never the email or order (FR-012).
    await page.goto(`/en/products/${productB.slug}/reviews`);
    const publicHtml = await page.content();
    expect(publicHtml).toContain("Bader");
    expect(publicHtml).not.toContain(b.email);
    expect(publicHtml).not.toContain(bOrder);
    // The product page too, including its JSON-LD (the HTML holds the script tags).
    await page.goto(`/en/products/${productB.slug}`);
    const productHtml = await page.content();
    expect(productHtml).not.toContain(b.email);
    expect(productHtml).not.toContain(bOrder);

    expect(await snapshotOf(b), "B's orders, addresses, reviews and wishlist are unchanged").toBe(before);
    await noJs.context().close();
  } finally {
    await deleteTempProducts([productA.id, productB.id]);
  }
});

test("guests reach no customer page or customer data (US2-6)", async ({ page }) => {
  const owner = await signUpAndVerify(page);
  const [orderNumber] = await createOrdersFor(owner.email, { pending: 1 });
  await page.context().clearCookies();

  for (const path of ["/en/orders", "/en/account", "/en/account/addresses/new", "/en/wishlist", "/en/reviews", "/en/checkout"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/en\/login\?/);
  }
  // One order's page answers "not found" to anyone but its owner, guests included, so it never
  // reveals that the number exists (specs/007-checkout research, FR-024).
  const orderPage = await page.goto(`/en/orders/${orderNumber}`);
  expect(orderPage?.status()).toBe(404);
  await expect(page.locator("body")).not.toContainText(orderNumber);

  const wishlist = await page.request.get("/api/wishlist");
  expect(await wishlist.json()).toEqual({ slugs: [] });
  const status = await page.request.get("/api/reviews/status?product=sunset-tulips");
  expect(await status.json()).toEqual({ state: "guest" });
});

test("one guest can't read or change another guest's cart (US2-7, FR-013)", async ({ browser, baseURL }) => {
  const first = await (await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } })).newPage();
  const second = await (await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } })).newPage();

  await addFromProductPage(first, "sunset-tulips");
  expect(await cartCount(first)).toBe(1);

  // The second guest has no cart, and a made-up token of the right shape finds nothing.
  await second.context().addCookies([{ name: "cart_token", value: "A".repeat(43), url: baseURL ?? "http://localhost:3000" }]);
  expect(await cartCount(second)).toBe(0);
  expect(await cartCount(first)).toBe(1);

  await first.context().close();
  await second.context().close();
});
