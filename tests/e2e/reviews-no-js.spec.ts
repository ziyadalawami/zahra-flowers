import type { Browser, Page } from "@playwright/test";
import { makePhoto, signUpAdminAndLogIn } from "./helpers/admin";
import { cleanUpReviewProducts, insertReview, insertReviewer, orderFor, reviewProduct, reviewRow } from "./helpers/reviews";
import { expect, logIn, randomIp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/017-product-reviews T056: every review form works without JavaScript.

test.describe.configure({ mode: "serial", timeout: 180_000 });

/**
 * Logs in with JavaScript (the auth forms need it, see CLAUDE.md "Forms"), then returns a page in
 * a JavaScript-free context with the same cookies.
 */
async function noJsPage(
  browser: Browser,
  baseURL: string | undefined,
  logInAs: (page: Page) => Promise<unknown>,
): Promise<Page> {
  const headers = { "X-Forwarded-For": randomIp() };
  const login = await browser.newContext({ baseURL, extraHTTPHeaders: headers });
  await logInAs(await login.newPage());
  const storageState = await login.storageState();
  await login.close();
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: headers, javaScriptEnabled: false, storageState });
  return context.newPage();
}

test.afterAll(async () => {
  await cleanUpReviewProducts();
});

test("write with a photo, then delete in two steps", async ({ browser, baseURL }) => {
  const product = await reviewProduct();
  let email = "";
  const page = await noJsPage(browser, baseURL, async (jsPage) => {
    const account = await signUpAndVerify(jsPage);
    email = account.email;
    await logIn(jsPage, { email });
  });
  await orderFor(email, product.id);

  await page.goto(`/en/reviews/${product.slug}`);
  await expect(page.getByText("Without JavaScript, all photos together must be under 4 MB.")).toBeVisible();
  await page.getByRole("radio", { name: "4 stars" }).check({ force: true });
  await page.getByLabel("Your review", { exact: true }).fill("Lovely bouquet, sent without scripts.");
  await page.getByLabel("Photos (optional)").setInputFiles({
    name: "small.jpg",
    mimeType: "image/jpeg",
    buffer: await makePhoto({ width: 800, height: 1000 }),
  });
  await page.getByRole("button", { name: "Send review" }).click();
  await expect(page).toHaveURL(/\/en\/reviews\?notice=submitted/);
  const [row] = await sql<{ id: string; photos: number }>(
    `select r.id, (select count(*)::int from review_photos p where p.review_id = r.id) as photos
       from reviews r where r.product_id = $1`,
    [product.id],
  );
  expect(row.photos).toBe(1);

  await page.getByRole("button", { name: "Delete review" }).click();
  await expect(page.getByRole("heading", { name: "Delete this review?" })).toBeVisible();
  await page.locator('[data-slot="delete-review-confirm"]').getByRole("button", { name: "Delete review" }).click();
  await expect(page).toHaveURL(/\/en\/reviews\?notice=deleted$/);
  expect(await reviewRow(row.id)).toBeNull();
});

test("staff publish a review", async ({ browser, baseURL }) => {
  const product = await reviewProduct();
  const writer = await insertReviewer("Nour Saleh");
  const review = await insertReview({ email: writer.email, productId: product.id, rating: 5, body: "Wonderful scent and colour.", photos: 1 });

  const page = await noJsPage(browser, baseURL, (jsPage) => signUpAdminAndLogIn(jsPage));
  await page.goto(`/en/admin/reviews/${review.id}`);
  await page.locator('[data-slot="moderation-photo"]').getByRole("radio", { name: "Approve", exact: true }).check();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("The review is published.")).toBeVisible();
  expect(await reviewRow(review.id)).toMatchObject({ status: "PUBLISHED" });
});
