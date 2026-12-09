import { makePhoto } from "./helpers/admin";
import { waitForHydration } from "./helpers/checkout";
import { cleanUpReviewProducts, orderFor, reviewProduct } from "./helpers/reviews";
import { expect, logIn, signUpAndVerify, test } from "./helpers/users";

// specs/023-offline-forms T007 (e), spec Edge Cases: a review sent while offline keeps its text,
// rating and chosen photos. It uses a fresh product (tests/e2e/helpers/reviews.ts), so this file
// runs in the serial `catalog-mutating` project.

test.describe.configure({ mode: "serial", timeout: 180_000 });

test.afterAll(async () => {
  await cleanUpReviewProducts();
});

test("a review sent offline keeps its text, rating and photos", async ({ page, context }) => {
  const product = await reviewProduct();
  const account = await signUpAndVerify(page, { name: "Offline Reviewer" });
  await logIn(page, { email: account.email });
  await orderFor(account.email, product.id);

  await page.goto(`/en/reviews/${product.slug}`);
  await waitForHydration(page);
  await page.locator('[data-slot="rating-input"] label').nth(3).click();
  const body = page.getByLabel("Your review", { exact: true });
  await body.fill("Fresh and fragrant, they lasted all week.");
  await page.getByLabel("Photos (optional)").setInputFiles([
    { name: "bouquet-1.jpg", mimeType: "image/jpeg", buffer: await makePhoto({ width: 900, height: 1200 }) },
    { name: "bouquet-2.jpg", mimeType: "image/jpeg", buffer: await makePhoto({ width: 900, height: 1200 }) },
  ]);
  await expect(page.getByText("2 of 4 photos")).toBeVisible();

  await context.setOffline(true);
  await page.getByRole("button", { name: "Send review" }).click();

  await expect(page.locator('[data-slot="offline-toast"]')).toContainText("Nothing was sent.");
  await expect(page).toHaveURL(new RegExp(`/en/reviews/${product.slug}$`));
  await expect(body).toHaveValue("Fresh and fragrant, they lasted all week.");
  await expect(page.locator('[data-slot="rating-input"] input').nth(3)).toBeChecked();
  await expect(page.getByText("2 of 4 photos")).toBeVisible();

  await context.setOffline(false);
  await page.getByRole("button", { name: "Send review" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/reviews\\?notice=submitted&product=${product.slug}$`));
});
