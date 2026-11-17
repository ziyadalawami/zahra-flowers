import type { Browser } from "@playwright/test";
import { addDays } from "../../src/lib/checkout/delivery-date";
import {
  continueToReview,
  customerWithCart,
  DEFAULT_DETAILS,
  expectedEarliestDate,
  field,
  fillCheckoutDetails,
  findOrders,
} from "./helpers/checkout";
import { expect, randomIp, test } from "./helpers/users";

// specs/007-checkout FR-030: checkout works without JavaScript (plain forms and a native date
// input). The account and cart are arranged with JavaScript on, in another context.

// Each test signs up, verifies, logs in and fills a cart before checking out.
test.describe.configure({ timeout: 90_000 });

test.use({ javaScriptEnabled: false });

async function arrange(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: true,
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const page = await context.newPage();
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  const state = await context.storageState();
  await context.close();
  return { account, state };
}

test("the whole checkout works without JavaScript", async ({ browser, baseURL }) => {
  const { account, state } = await arrange(browser, baseURL);
  const context = await browser.newContext({ baseURL, storageState: state, javaScriptEnabled: false });
  const page = await context.newPage();

  await page.goto("/en/checkout");
  await expect(page.locator('input[type="date"][name="deliveryDate"]')).toBeVisible();

  // A past date comes back with the range error, and the other values are kept.
  await fillCheckoutDetails(page, { deliveryDate: addDays(expectedEarliestDate(), -2) });
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page.getByText(/Choose a date from/)).toBeVisible();
  await expect(field(page, "addressStreet")).toHaveValue(DEFAULT_DETAILS.addressStreet);

  await page.locator('input[type="date"][name="deliveryDate"]').fill(DEFAULT_DETAILS.deliveryDate);
  await continueToReview(page);

  await page.locator('input[name="codConfirmed"]').check();
  await page.locator('[data-slot="place-order"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/orders\/[0-9A-Z]{8}\?placed=1$/);
  await expect(page.locator('[data-slot="order-status"]')).toHaveText("Pending");
  expect(await findOrders(account.email)).toHaveLength(1);
  await context.close();
});
