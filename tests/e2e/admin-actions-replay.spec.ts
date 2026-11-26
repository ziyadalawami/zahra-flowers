import type { Browser, Locator, Page } from "@playwright/test";
import { ageSessions, createTempProduct, deleteTempProducts, makePhoto, signUpAdminAndLogIn } from "./helpers/admin";
import { createOrdersFor } from "./helpers/checkout";
import { createCoupon } from "./helpers/coupons";
import { resetDeliverySettingsWith } from "./helpers/delivery-defaults";
import { captureForm, replayForm, type CapturedForm, type ReplayOptions } from "./helpers/replay";
import { insertReview, insertReviewer } from "./helpers/reviews";
import { expect, logIn, randomIp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/020-roles-security-hardening US1-3, FR-006, SC-001, research R1, contracts/admin-entries.md.
// Every admin action is read as an admin (JavaScript off, so the form carries its real action id),
// then sent again as a guest and as a customer: the server must refuse it and nothing may change.
// The same request sent as the admin must work, which proves the replay reaches the action.
// Runs in the serial `catalog-mutating` project: it edits products, catalog text and delivery.

test.describe.configure({ timeout: 180_000 });

type Windows = { admin: Page; guest: Page; customer: Page; adminEmail: string };

async function windows(browser: Browser, page: Page, baseURL: string | undefined): Promise<Windows> {
  const { email: adminEmail } = await signUpAdminAndLogIn(page);
  const storageState = await page.context().storageState();
  const headers = { "X-Forwarded-For": randomIp() };
  const admin = await (await browser.newContext({ baseURL, javaScriptEnabled: false, storageState, extraHTTPHeaders: headers })).newPage();
  const guest = await (await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } })).newPage();
  const customer = await (await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } })).newPage();
  const account = await signUpAndVerify(customer);
  await logIn(customer, { email: account.email });
  return { admin, guest, customer, adminEmail };
}

async function closeAll({ admin, guest, customer }: Windows): Promise<void> {
  for (const window of [admin, guest, customer]) await window.context().close();
}

/** The whole row as JSON text, so any change to it shows. */
async function row(table: string, where: string, params: unknown[]): Promise<string> {
  const rows = await sql<{ snapshot: string | null }>(`select to_jsonb(t)::text as snapshot from ${table} t where ${where}`, params);
  return rows[0]?.snapshot ?? "missing";
}

/** The form that holds `button` (its nearest form ancestor, even when the slot is on the form). */
function formOf(_page: Page, button: Locator): Locator {
  return button.locator("xpath=ancestor::form[1]");
}

/**
 * Replays `captured` as the guest and the customer (refused, row unchanged), then as the admin
 * (row changed).
 */
async function expectAdminOnly(
  { admin, guest, customer }: Windows,
  captured: CapturedForm,
  snapshot: () => Promise<string>,
  options: ReplayOptions = {},
): Promise<void> {
  const before = await snapshot();

  const asGuest = await replayForm(guest.request, captured, options);
  expect(asGuest.status(), "a guest is sent to log in").toBe(303);
  expect(asGuest.headers().location ?? "").toContain("/login");
  expect(await snapshot()).toBe(before);

  const asCustomer = await replayForm(customer.request, captured, options);
  expect(asCustomer.status()).toBeLessThan(500);
  expect(await asCustomer.text()).not.toContain('data-slot="admin-nav"');
  expect(await snapshot()).toBe(before);

  const asAdmin = await replayForm(admin.request, captured, options);
  expect(asAdmin.status()).toBeLessThan(500);
  expect(await snapshot(), "the same request works for an admin").not.toBe(before);
}

test("order status and refund actions refuse guests and customers", async ({ page, browser, baseURL }) => {
  const owner = await signUpAndVerify(page, { name: "Owner" });
  const [statusOrder, refundOrder] = await createOrdersFor(owner.email, { pending: 2 });
  await page.context().clearCookies();
  const w = await windows(browser, page, baseURL);

  // changeOrderStatusAction: pick a status, review, then capture the confirm step.
  await w.admin.goto(`/en/admin/orders/${statusOrder}`);
  await w.admin.locator('[data-slot="order-status-form"]').getByRole("radio", { name: "Preparing", exact: true }).check();
  await w.admin.getByRole("button", { name: "Change status" }).click();
  const confirmStatus = w.admin.locator('[data-slot="order-status-confirm"] button[name="intent"][value="confirm"]');
  await expect(confirmStatus).toBeVisible();
  await expectAdminOnly(w, await captureForm(formOf(w.admin, confirmStatus), confirmStatus), () =>
    row("orders", "order_number = $1", [statusOrder]),
  );

  // markRefundedAction: a cancelled card order that was paid needs a refund by hand.
  await sql(
    `update orders set status = 'CANCELLED', payment_method = 'CARD', payment_status = 'PAID', paid_at = now(),
            payment_reference = 'fake_pi_replay', refund_state = 'NEEDED' where order_number = $1`,
    [refundOrder],
  );
  await w.admin.goto(`/en/admin/orders/${refundOrder}`);
  await w.admin.locator('[data-slot="mark-refunded-form"] button').click();
  const confirmRefund = w.admin.locator('[data-slot="mark-refunded-confirm"] button[value="confirm"]');
  await expect(confirmRefund).toBeVisible();
  await expectAdminOnly(w, await captureForm(formOf(w.admin, confirmRefund), confirmRefund), () =>
    row("orders", "order_number = $1", [refundOrder]),
  );

  await closeAll(w);
});

test("product actions refuse guests and customers", async ({ page, browser, baseURL }) => {
  const product = await createTempProduct();
  const doomed = await createTempProduct();
  const w = await windows(browser, page, baseURL);
  try {
    // saveProductAction
    await w.admin.goto(`/en/admin/products/${product.id}`);
    const save = w.admin.locator('[data-slot="product-form"] button[name="intent"][value="save"]').last();
    await expectAdminOnly(
      w,
      await captureForm(w.admin.locator('[data-slot="product-form"]'), save),
      () => row("products", "id = $1", [product.id]),
      { overrides: { nameEn: `${product.nameEn} replayed` } },
    );

    // uploadProductPhotoAction
    await w.admin.goto(`/en/admin/products/${product.id}`);
    const upload = w.admin.locator('button[name="intent"][value="upload"]');
    const photo = await makePhoto({ width: 1600, height: 2000 });
    await expectAdminOnly(
      w,
      await captureForm(formOf(w.admin, upload), upload),
      // Without JavaScript the upload stores the file and attaches it on the next save (008 research R7).
      async () =>
        String(
          (
            await sql<{ count: string }>(
              "select count(*) from photo_files where created_by_id = (select id from users where email = $1)",
              [w.adminEmail.toLowerCase()],
            )
          )[0].count,
        ),
      { files: { photoFile: { name: "replay.jpg", mimeType: "image/jpeg", buffer: photo } } },
    );

    // deleteProductAction: review, then capture the confirm step.
    await w.admin.goto(`/en/admin/products/${doomed.id}`);
    await w.admin.locator('button[name="intent"][value="review"]').click();
    const confirmDelete = w.admin.locator('button[name="intent"][value="confirm"]');
    await expect(confirmDelete).toBeVisible();
    await expectAdminOnly(w, await captureForm(formOf(w.admin, confirmDelete), confirmDelete), () =>
      row("products", "id = $1", [doomed.id]),
    );
  } finally {
    await deleteTempProducts([product.id, doomed.id]);
    await closeAll(w);
  }
});

test("category, occasion and delivery actions refuse guests and customers", async ({ page, browser, baseURL }) => {
  const w = await windows(browser, page, baseURL);
  const [category] = await sql<{ id: string }>("select id from categories order by position limit 1");
  const [occasion] = await sql<{ id: string }>("select id from occasions order by position limit 1");
  try {
    // saveCategoryAction and saveOccasionAction (the text is saved unchanged; only updated_at moves).
    for (const [path, table, id] of [
      [`/en/admin/categories/${category.id}`, "categories", category.id],
      [`/en/admin/occasions/${occasion.id}`, "occasions", occasion.id],
    ] as const) {
      await w.admin.goto(path);
      const form = w.admin.locator('[data-slot="catalog-text-form"]');
      await expectAdminOnly(w, await captureForm(form, form.locator('button[type="submit"]').last()), () =>
        row(table, "id = $1", [id]),
      );
    }

    // saveDeliverySettingsAction
    await w.admin.goto("/en/admin/delivery");
    const delivery = w.admin.locator('[data-slot="delivery-settings-form"]');
    await expectAdminOnly(w, await captureForm(delivery, delivery.locator('button[type="submit"]').last()), () =>
      row("delivery_settings", "id = 1", []),
    );
  } finally {
    await resetDeliverySettingsWith((text, params) => sql(text, params));
    await closeAll(w);
  }
});

test("review moderation and coupon actions refuse guests and customers", async ({ page, browser, baseURL }) => {
  const product = await createTempProduct();
  const reviewer = await insertReviewer("Layla");
  const review = await insertReview({
    email: reviewer.email,
    productId: product.id,
    rating: 5,
    body: "Lovely tulips, fresh for a week.",
  });
  // A second, unmoderated review whose photo stays hidden.
  const hidden = await insertReview({
    email: (await insertReviewer("Huda")).email,
    productId: product.id,
    rating: 4,
    body: "Pretty colours and a sweet scent.",
    photos: 1,
  });
  const coupon = await createCoupon();
  const w = await windows(browser, page, baseURL);
  try {
    // moderateReviewAction
    await w.admin.goto(`/en/admin/reviews/${review.id}`);
    const publish = w.admin.locator('[data-slot="moderation-form"] button[name="intent"][value="publish"]');
    await expectAdminOnly(w, await captureForm(w.admin.locator('[data-slot="moderation-form"]'), publish), () =>
      row("reviews", "id = $1", [review.id]),
    );

    // saveCouponAction (saved unchanged; the version moves)
    await w.admin.goto(`/en/admin/coupons/${coupon.id}`);
    const couponForm = w.admin.locator("form", { has: w.admin.locator(`input[name="id"][value="${coupon.id}"]`) }).first();
    await expectAdminOnly(w, await captureForm(couponForm, couponForm.locator('button[type="submit"]').last()), () =>
      row("coupons", "id = $1", [coupon.id]),
    );

    // setCouponEnabledAction
    await w.admin.goto(`/en/admin/coupons/${coupon.id}`);
    const enabled = w.admin.locator('[data-slot="coupon-enabled-form"]');
    await expectAdminOnly(w, await captureForm(enabled, enabled.locator('button[type="submit"]').last()), () =>
      row("coupons", "id = $1", [coupon.id]),
    );

    // A hidden review photo needs a current admin login too (FR-007, research R2).
    const photoPath = `/media/reviews/${hidden.photoIds[0]}.jpg`;
    expect((await w.guest.request.get(photoPath)).status()).toBe(404);
    expect((await w.admin.request.get(photoPath)).status()).toBe(200);
    await ageSessions(w.adminEmail, 13);
    expect((await w.admin.request.get(photoPath)).status()).toBe(404);
  } finally {
    await deleteTempProducts([product.id]);
    await closeAll(w);
  }
});
