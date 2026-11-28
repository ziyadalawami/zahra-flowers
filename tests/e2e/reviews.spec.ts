import type { Browser, Page } from "@playwright/test";
import { makePhoto, signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { waitForHydration } from "./helpers/checkout";
import {
  cleanUpReviewProducts,
  insertReview,
  insertReviewer,
  orderFor,
  productCard,
  productRating,
  reviewProduct,
  reviewRow,
  reviewsSection,
} from "./helpers/reviews";
import { expect, logIn, signUpAndVerify, sql, test } from "./helpers/users";

// specs/017-product-reviews T026, T046, T055: writing, showing and managing reviews. Every test
// uses a fresh product (tests/e2e/helpers/reviews.ts explains the cache rules), so this file runs
// in the serial `catalog-mutating` project.

test.describe.configure({ mode: "serial", timeout: 180_000 });

test.afterAll(async () => {
  await cleanUpReviewProducts();
});

const BODY = "Lovely peonies, they opened fully and lasted a week.";

async function customer(page: Page, name = "Sara Ahmed") {
  const account = await signUpAndVerify(page, { name });
  await logIn(page, { email: account.email });
  return account;
}

async function chooseRating(page: Page, stars: number) {
  await page.locator('[data-slot="rating-input"] label').nth(stars - 1).click();
}

async function addPhotos(page: Page, count: number) {
  const files = await Promise.all(
    Array.from({ length: count }, async (_, index) => ({
      name: `bouquet-${index + 1}.jpg`,
      mimeType: "image/jpeg",
      buffer: await makePhoto({ width: 900, height: 1200 }),
    })),
  );
  await page.getByLabel(/^(Photos \(optional\)|صور \(اختياري\))$/).setInputFiles(files);
}

async function reviewIdFor(email: string, productId: string): Promise<string> {
  const [row] = await sql<{ id: string }>(
    "select r.id from reviews r join users u on u.id = r.user_id where u.email = $1 and r.product_id = $2",
    [email.toLowerCase(), productId],
  );
  return row.id;
}

async function publishAsStaff(browser: Browser, reviewId: string, photoDecisions: ("Approve" | "Reject")[] = []) {
  const context = await browser.newContext();
  const admin = await context.newPage();
  await signUpAdminAndLogIn(admin);
  await admin.goto(`/en/admin/reviews/${reviewId}`);
  await waitForHydration(admin);
  for (const [index, decision] of photoDecisions.entries()) {
    await admin
      .locator('[data-slot="moderation-photo"]')
      .nth(index)
      .getByRole("radio", { name: decision, exact: true })
      .check();
  }
  await admin.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(admin.getByText("The review is published.")).toBeVisible();
  await context.close();
}

test.describe("write", () => {
  test("an eligible customer writes a review with two photos; nothing is public yet", async ({ page, browser }) => {
    const product = await reviewProduct();
    const account = await customer(page);
    const orderNumber = await orderFor(account.email, product.id);

    // The order page links each delivered line to its review.
    await page.goto(`/en/orders/${orderNumber}`);
    await page.getByRole("link", { name: `Write a review of ${product.nameEn}` }).click();
    await expect(page).toHaveURL(new RegExp(`/en/reviews/${product.slug}$`));
    await waitForHydration(page);
    await expectNoSeriousA11yIssues(page);

    await chooseRating(page, 4);
    await page.getByLabel("Your review", { exact: true }).fill(BODY);
    await addPhotos(page, 2);
    await expect(page.getByText("2 of 4 photos")).toBeVisible();
    await page.getByRole("button", { name: "Send review" }).click();

    await expect(page).toHaveURL(new RegExp(`/en/reviews\\?notice=submitted&product=${product.slug}$`));
    await expect(page.getByRole("status").filter({ hasText: product.nameEn })).toBeVisible();
    const item = page.locator('[data-slot="my-reviews-list"] li').first();
    await expect(item.locator('[data-slot="review-status"]')).toHaveText("Awaiting approval");
    await expect(item).toContainText(BODY);

    const reviewId = await reviewIdFor(account.email, product.id);
    const [photo] = await sql<{ id: string }>("select id from review_photos where review_id = $1 order by position", [reviewId]);
    expect((await page.request.get(`/media/reviews/${photo.id}.jpg`)).status()).toBe(200);
    const stranger = await browser.newContext();
    expect((await stranger.request.get(`/media/reviews/${photo.id}.jpg`)).status()).toBe(404);
    await stranger.close();

    // Not counted anywhere yet.
    expect(await productRating(product.id)).toEqual({ count: 0, sum: 0 });
    await page.goto(`/en/products/${product.slug}`);
    await expect(page.locator('[data-slot="rating-summary"]')).toHaveCount(0);
    await expect(reviewsSection(page)).toContainText("No reviews yet.");
  });

  test("the form works in Arabic", async ({ page }) => {
    const product = await reviewProduct();
    const account = await signUpAndVerify(page, { locale: "ar", name: "سارة أحمد" });
    await logIn(page, { email: account.email });
    await orderFor(account.email, product.id);
    await page.goto(`/ar/reviews/${product.slug}`);
    await waitForHydration(page);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expectNoSeriousA11yIssues(page);
    await chooseRating(page, 5);
    await page.getByLabel("رأيك", { exact: true }).fill("باقة رائعة جدًا وصلت في الموعد.");
    await page.getByRole("button", { name: "أرسل التقييم" }).click();
    await expect(page).toHaveURL(/\/ar\/reviews\?notice=submitted/);
    await expect(page.locator('[data-slot="review-status"]').first()).toHaveText("بانتظار الموافقة");
  });

  test("validation errors are translated and keep the text", async ({ page }) => {
    const product = await reviewProduct();
    const account = await customer(page);
    await orderFor(account.email, product.id);
    await page.goto(`/en/reviews/${product.slug}`);
    await waitForHydration(page);

    // No rating, too short.
    await page.getByLabel("Your review", { exact: true }).fill("Nice");
    await page.getByRole("button", { name: "Send review" }).click();
    await expect(page.getByText("Choose a rating from 1 to 5 stars.")).toBeVisible();
    await expect(page.getByText("Write at least 10 characters.")).toBeVisible();
    await expect(page.getByLabel("Your review", { exact: true })).toHaveValue("Nice");

    // Too long.
    await chooseRating(page, 3);
    await page.getByLabel("Your review", { exact: true }).fill("a".repeat(2001));
    await page.getByRole("button", { name: "Send review" }).click();
    await expect(page.getByText("Keep your review to 2000 characters or fewer.")).toBeVisible();

    // A GIF is refused in the browser; a fifth photo doesn't fit.
    await page.getByLabel("Photos (optional)").setInputFiles({
      name: "moving.gif",
      mimeType: "image/gif",
      buffer: await makePhoto({ width: 900, height: 1200, format: "gif" }),
    });
    await expect(page.getByText("Use a JPEG, PNG or WebP photo.")).toBeVisible();
    await addPhotos(page, 5);
    await expect(page.getByText("4 of 4 photos")).toBeVisible();
    await expect(page.getByText("You can add up to 4 photos. Remove some and try again.")).toBeVisible();
  });

  test("customers without a delivered order and guests can't review", async ({ page, browser }) => {
    const product = await reviewProduct();
    const account = await customer(page);
    await orderFor(account.email, product.id, { status: "PENDING" });
    await page.goto(`/en/reviews/${product.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You can't review this product yet");
    await expect(page.getByRole("button", { name: "Send review" })).toHaveCount(0);

    const guest = await (await browser.newContext()).newPage();
    await guest.goto(`/en/reviews/${product.slug}`);
    await expect(guest).toHaveURL(/\/en\/login\?/);
    await expect(guest.getByText("Please log in to review products you have received.")).toBeVisible();
    await guest.context().close();
  });
});

test.describe("shopping", () => {
  test("ratings and reviews show on cards, the product page and in JSON-LD", async ({ page, browser }) => {
    const product = await reviewProduct();
    const writers = await Promise.all([0, 1, 2, 3].map((n) => insertReviewer(`Writer${n} Lastname`)));
    // Two published and one awaiting before the first visit; the third published one goes through
    // the admin page, which refreshes the listing caches.
    await insertReview({ email: writers[0].email, productId: product.id, rating: 5, body: "Beautiful colours, lasted ten days.", status: "PUBLISHED", publishedAt: new Date(Date.now() - 3 * 86_400_000) });
    await insertReview({ email: writers[1].email, productId: product.id, rating: 4, body: "باقة جميلة جدًا ورائحتها هادئة.", status: "PUBLISHED", publishedAt: new Date(Date.now() - 2 * 86_400_000), photos: 1 });
    await insertReview({ email: writers[2].email, productId: product.id, rating: 1, body: "Still waiting for a decision.", status: "PENDING" });
    const third = await insertReview({ email: writers[3].email, productId: product.id, rating: 4, body: "Fresh and well wrapped.", status: "PENDING" });
    await publishAsStaff(browser, third.id);

    // 13 / 3 → 4.3.
    for (const locale of ["en", "ar"] as const) {
      await page.goto(`/${locale}/shop?q=${encodeURIComponent(product.nameEn)}`);
      const summary = productCard(page, product.slug).locator('[data-slot="rating-summary"]');
      await expect(summary).toContainText("4.3");
      await expect(summary).toContainText("(3)");
    }
    await page.goto(`/en/shop?q=${encodeURIComponent(product.nameEn)}`);
    await expect(productCard(page, product.slug).locator('[data-slot="rating-summary"] .sr-only')).toHaveText(
      "Rated 4.3 out of 5, 3 reviews",
    );

    await page.goto(`/en/products/${product.slug}`);
    await waitForHydration(page);
    await expect(page.locator('a[data-slot="rating-summary"]').first()).toHaveAttribute("href", "#reviews");
    const cards = reviewsSection(page).locator('[data-slot="review-card"]');
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toContainText("Fresh and well wrapped.");
    await expect(cards.first()).toContainText("Writer3 L.");
    await expect(reviewsSection(page)).not.toContainText("Still waiting for a decision.");
    // An Arabic review keeps its own direction on the English page.
    const arabic = cards.nth(1).locator("bdi[dir='auto']");
    expect(await arabic.evaluate((element) => getComputedStyle(element).direction)).toBe("rtl");

    // The photo opens in a dialog and Escape closes it.
    await cards.nth(1).locator('[data-slot="review-photos"] a').first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    // JSON-LD matches the visible values (SC-008).
    const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(jsonLd.aggregateRating).toMatchObject({ ratingValue: 4.3, reviewCount: 3 });
    expect(jsonLd.review).toHaveLength(3);
    await expectNoSeriousA11yIssues(page);

    await page.goto(`/ar/products/${product.slug}`);
    await expectNoSeriousA11yIssues(page);
  });

  test("a product without reviews shows no rating and no JSON-LD rating", async ({ page }) => {
    const product = await reviewProduct();
    await page.goto(`/en/products/${product.slug}`);
    await expect(page.locator('[data-slot="rating-summary"]')).toHaveCount(0);
    const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(jsonLd.aggregateRating).toBeUndefined();
  });

  test("twelve reviews: ten on the page, the rest on the second page of all reviews", async ({ page }) => {
    const product = await reviewProduct();
    for (let n = 0; n < 12; n += 1) {
      const account = await insertReviewer(`Reader${n} Smith`);
      await insertReview({
        email: account.email,
        productId: product.id,
        rating: 5,
        body: `Review number ${n} about these flowers.`,
        status: "PUBLISHED",
        publishedAt: new Date(Date.now() - (12 - n) * 60_000),
      });
    }
    await page.goto(`/en/products/${product.slug}`);
    await expect(reviewsSection(page).locator('[data-slot="review-card"]')).toHaveCount(10);
    await page.getByRole("link", { name: "See all 12 reviews" }).click();
    await expect(page).toHaveURL(new RegExp(`/en/products/${product.slug}/reviews$`));
    await expect(page.locator('[data-slot="review-card"]')).toHaveCount(10);
    await page.goto(`/en/products/${product.slug}/reviews?page=2`);
    await expect(page.locator('[data-slot="review-card"]')).toHaveCount(2);
    await page.goto(`/en/products/${product.slug}/reviews?page=9`);
    await expect(page).toHaveURL(new RegExp(`/en/products/${product.slug}/reviews\\?page=2$`));
  });

  test("the review prompt answers guests, eligible, ineligible and reviewed customers", async ({ page, browser }) => {
    const product = await reviewProduct();
    const guest = await (await browser.newContext()).newPage();
    await guest.goto(`/en/products/${product.slug}`);
    await waitForHydration(guest);
    await expect(guest.locator('[data-slot="review-prompt"]')).toHaveAttribute("data-state", "guest");
    await guest.context().close();

    const account = await customer(page);
    await page.goto(`/en/products/${product.slug}`);
    await expect(page.locator('[data-slot="review-prompt"]')).toHaveAttribute("data-state", "ineligible");

    await orderFor(account.email, product.id);
    await page.reload();
    await expect(page.locator('[data-slot="review-prompt"]')).toHaveAttribute("data-state", "eligible");

    await insertReview({ email: account.email, productId: product.id, rating: 3, body: "Good, but smaller than expected." });
    await page.reload();
    const prompt = page.locator('[data-slot="review-prompt"]');
    await expect(prompt).toHaveAttribute("data-state", "reviewed");
    await expect(prompt).toContainText("Awaiting approval");
    await expect(prompt.getByRole("link", { name: "Edit your review" })).toBeVisible();
  });
});

test.describe("manage", () => {
  test("editing a published review sends it back for approval and the customer wins over stale staff", async ({ page, browser }) => {
    const product = await reviewProduct();
    const account = await customer(page);
    await orderFor(account.email, product.id);
    const review = await insertReview({ email: account.email, productId: product.id, rating: 5, body: BODY, status: "PENDING", photos: 1 });

    // Staff open the pending version, then another admin publishes it.
    const staffContext = await browser.newContext();
    const staff = await staffContext.newPage();
    await signUpAdminAndLogIn(staff);
    await staff.goto(`/en/admin/reviews/${review.id}`);
    await waitForHydration(staff);
    await publishAsStaff(browser, review.id, ["Approve"]);
    expect(await productRating(product.id)).toEqual({ count: 1, sum: 5 });

    // The customer edits the version they had open: it goes back to Awaiting approval.
    await page.goto(`/en/reviews/${product.slug}`);
    await waitForHydration(page);
    await expect(page.getByText("Saving changes sends your review back for approval.", { exact: false })).toBeVisible();
    await chooseRating(page, 2);
    await page.getByLabel("Remove photo 1").check();
    await addPhotos(page, 1);
    await expect(page.getByText("1 of 4 photos")).toBeVisible();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/en\/reviews\?notice=submitted/);
    expect(await reviewRow(review.id)).toMatchObject({ status: "PENDING", rating: 2 });
    expect(await productRating(product.id)).toEqual({ count: 0, sum: 0 });
    const photos = await sql<{ id: string }>("select id from review_photos where review_id = $1", [review.id]);
    expect(photos).toHaveLength(1);
    expect(photos[0].id).not.toBe(review.photoIds[0]);

    // The stale staff tab is refused.
    await staff.locator('[data-slot="moderation-photo"]').first().getByRole("radio", { name: "Approve", exact: true }).check();
    await staff.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(staff.getByText("This review has already changed.", { exact: false })).toBeVisible();
    await staffContext.close();

    // Two customer tabs: the second save is refused.
    const second = await page.context().newPage();
    await second.goto(`/en/reviews/${product.slug}`);
    await page.goto(`/en/reviews/${product.slug}`);
    await page.getByLabel("Your review", { exact: true }).fill(`${BODY} Edited once.`);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/notice=submitted/);
    await second.getByLabel("Your review", { exact: true }).fill(`${BODY} Edited twice.`);
    await second.getByRole("button", { name: "Save changes" }).click();
    await expect(second.getByText("This review was changed in another tab or window.", { exact: false })).toBeVisible();
    await second.close();
  });

  test("deleting asks first, then removes the review and recounts", async ({ page }) => {
    const product = await reviewProduct();
    const account = await customer(page);
    await orderFor(account.email, product.id);
    const review = await insertReview({ email: account.email, productId: product.id, rating: 4, body: BODY, status: "PUBLISHED" });
    expect(await productRating(product.id)).toEqual({ count: 1, sum: 4 });

    await page.goto("/en/reviews");
    await waitForHydration(page);
    const item = page.locator(`[data-slot="my-reviews-list"] li[data-review-id="${review.id}"]`);
    await item.getByRole("button", { name: "Delete review" }).click();
    const confirm = item.locator('[data-slot="delete-review-confirm"]');
    await expect(confirm.getByRole("heading", { name: "Delete this review?" })).toBeFocused();
    await confirm.getByRole("button", { name: "Keep it" }).click();
    await expect(confirm).toHaveCount(0);
    expect(await reviewRow(review.id)).not.toBeNull();

    await item.getByRole("button", { name: "Delete review" }).click();
    await item.locator('[data-slot="delete-review-confirm"]').getByRole("button", { name: "Delete review" }).click();
    await expect(page).toHaveURL(/\/en\/reviews\?notice=deleted$/);
    await expect(page.getByText("Your review was deleted.")).toBeVisible();
    expect(await reviewRow(review.id)).toBeNull();
    expect(await productRating(product.id)).toEqual({ count: 0, sum: 0 });
    // Ready to review again.
    await expect(page.locator('[data-slot="ready-to-review-list"]')).toContainText(product.nameEn);
  });
});
