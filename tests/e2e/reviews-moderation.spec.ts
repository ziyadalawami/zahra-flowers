import type { Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { waitForHydration } from "./helpers/checkout";
import { cleanUpReviewProducts, insertReview, insertReviewer, productRating, reviewProduct, reviewRow, reviewsSection } from "./helpers/reviews";
import { expect, logIn, signUpAndVerify, sql, test } from "./helpers/users";

// specs/017-product-reviews T038: staff moderation (US2). Each test uses a fresh product with
// awaiting reviews inserted directly; public checks come after a moderation action, which
// refreshes the catalog caches.

test.describe.configure({ mode: "serial", timeout: 180_000 });

test.afterAll(async () => {
  await cleanUpReviewProducts();
});

async function author(page: Page) {
  const account = await signUpAndVerify(page, { name: "Layla Hassan" });
  return account;
}

function photoChoice(admin: Page, index: number, decision: "Approve" | "Reject") {
  return admin.locator('[data-slot="moderation-photo"]').nth(index).getByRole("radio", { name: decision, exact: true });
}

test("the overview counts awaiting reviews; publishing with one photo rejected shows only the other", async ({
  page,
  browser,
}) => {
  const product = await reviewProduct();
  const writer = await insertReviewer("Layla Hassan");
  const review = await insertReview({
    email: writer.email,
    productId: product.id,
    rating: 4,
    body: "Gorgeous roses, very fresh on arrival.",
    photos: 2,
  });

  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin");
  await expect(page.locator('[data-slot="admin-reviews-awaiting"]')).toContainText("awaiting approval");
  await page.goto("/en/admin/reviews");
  await expectNoSeriousA11yIssues(page);
  await page.locator(`[data-slot="admin-review-row"][data-review-id="${review.id}"]:visible`).getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/en/admin/reviews/${review.id}$`));
  await waitForHydration(page);

  // Publishing needs a decision on every photo.
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Approve or reject every photo before publishing.")).toBeVisible();

  await photoChoice(page, 0, "Approve").check();
  await photoChoice(page, 1, "Reject").check();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("The review is published.")).toBeVisible();
  expect(await productRating(product.id)).toEqual({ count: 1, sum: 4 });

  const guest = await browser.newContext();
  const shopper = await guest.newPage();
  await shopper.goto(`/en/products/${product.slug}`);
  const card = reviewsSection(shopper).locator('[data-slot="review-card"]');
  await expect(card).toHaveCount(1);
  await expect(card.locator('[data-slot="review-photos"] li')).toHaveCount(1);
  expect((await guest.request.get(`/media/reviews/${review.photoIds[0]}.jpg`)).status()).toBe(200);
  expect((await guest.request.get(`/media/reviews/${review.photoIds[1]}.jpg`)).status()).toBe(404);
  await guest.close();
});

test("rejecting with a reason is shown to the author; taking down recounts", async ({ page, browser }) => {
  const product = await reviewProduct();
  const writerContext = await browser.newContext();
  const writerPage = await writerContext.newPage();
  const writer = await author(writerPage);
  const rejected = await insertReview({ email: writer.email, productId: product.id, rating: 2, body: "Visit my shop for cheaper flowers!" });

  await signUpAdminAndLogIn(page);
  await page.goto(`/en/admin/reviews/${rejected.id}`);
  await waitForHydration(page);
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(page.getByText("Choose a reason.")).toBeVisible();
  await page.getByLabel("Reason (for rejecting or taking down)").selectOption("SPAM");
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  await expect(page.getByText("The review was rejected.")).toBeVisible();
  expect(await reviewRow(rejected.id)).toMatchObject({ status: "REJECTED", reject_reason: "SPAM" });

  await logIn(writerPage, { email: writer.email });
  await writerPage.goto("/en/reviews");
  const item = writerPage.locator(`[data-review-id="${rejected.id}"]`).first();
  await expect(item.locator('[data-slot="review-status"]')).toHaveText("Not published");
  await expect(item).toContainText("it looks like spam or advertising.");
  await writerContext.close();

  // Take down a published review.
  const other = await insertReviewer("Omar Khalid");
  const published = await insertReview({ email: other.email, productId: product.id, rating: 5, body: "Perfect for the occasion.", status: "PUBLISHED" });
  expect(await productRating(product.id)).toEqual({ count: 1, sum: 5 });
  await page.goto(`/en/admin/reviews/${published.id}`);
  await waitForHydration(page);
  await page.getByLabel("Reason (for rejecting or taking down)").selectOption("OFFENSIVE_LANGUAGE");
  await page.getByRole("button", { name: "Take down", exact: true }).click();
  await expect(page.getByText("The review was taken down.")).toBeVisible();
  expect(await productRating(product.id)).toEqual({ count: 0, sum: 0 });
  await expect(page.locator('[data-slot="review-history"]')).toContainText("Taken down by");
});

test("a second staff decision on the same version is refused", async ({ page }) => {
  const product = await reviewProduct();
  const writer = await insertReviewer("Layla Hassan");
  const review = await insertReview({ email: writer.email, productId: product.id, rating: 3, body: "Nice but a little small." });

  await signUpAdminAndLogIn(page);
  await page.goto(`/en/admin/reviews/${review.id}`);
  await waitForHydration(page);
  const second = await page.context().newPage();
  await second.goto(`/ar/admin/reviews/${review.id}`);
  await waitForHydration(second);
  await expectNoSeriousA11yIssues(second);

  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("The review is published.")).toBeVisible();
  await second.getByLabel("السبب (للرفض أو الإزالة)").selectOption("SPAM");
  await second.getByRole("button", { name: "ارفض", exact: true }).click();
  await expect(second.getByText("تغيّر هذا التقييم بالفعل.", { exact: false })).toBeVisible();
  expect(await reviewRow(review.id)).toMatchObject({ status: "PUBLISHED" });
});

test("customers and guests can't reach moderation", async ({ page, browser }) => {
  const product = await reviewProduct();
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const review = await insertReview({ email: account.email, productId: product.id, rating: 5, body: "Trying to publish myself." });

  await page.goto(`/en/admin/reviews/${review.id}`);
  await expect(page).toHaveURL(/\/en$/);
  const guest = await (await browser.newContext()).newPage();
  await guest.goto("/en/admin/reviews");
  await expect(guest).toHaveURL(/\/en\/login\?/);
  await guest.context().close();
  const [row] = await sql<{ status: string }>("select status::text as status from reviews where id = $1", [review.id]);
  expect(row.status).toBe("PENDING");
});
