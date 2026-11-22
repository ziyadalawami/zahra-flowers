import { waitForHydration } from "./helpers/checkout";
import { cleanUpReviewProducts, orderFor, reviewProduct } from "./helpers/reviews";
import { expect, logIn, signUpAndVerify, test } from "./helpers/users";

// specs/017-product-reviews T027: at most ten review saves an hour per customer (FR-009a).

test.describe.configure({ mode: "serial", timeout: 240_000 });

test.afterAll(async () => {
  await cleanUpReviewProducts();
});

test("the eleventh save in an hour is refused and keeps the text", async ({ page }) => {
  const product = await reviewProduct();
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  await orderFor(account.email, product.id);

  for (let n = 1; n <= 11; n += 1) {
    await page.goto(`/en/reviews/${product.slug}`);
    await waitForHydration(page);
    await page.locator('[data-slot="rating-input"] label').nth(4).click();
    const text = `Save number ${n}: still lovely flowers.`;
    await page.getByLabel("Your review", { exact: true }).fill(text);
    await page.getByRole("button", { name: n === 1 ? "Send review" : "Save changes" }).click();
    if (n <= 10) {
      await expect(page).toHaveURL(/\/en\/reviews\?notice=submitted/);
    } else {
      await expect(page.getByText("You've saved reviews many times in the last hour.", { exact: false })).toBeVisible();
      await expect(page.getByLabel("Your review", { exact: true })).toHaveValue(text);
    }
  }
});
