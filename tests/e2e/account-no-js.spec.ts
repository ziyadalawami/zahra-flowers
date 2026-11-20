import type { Browser, Page } from "@playwright/test";
import { fillAddressForm, listAddresses, readPhone, SAMPLE_ADDRESS } from "./helpers/account";
import { chooseSlot, comfortableDate, customerWithCart, field, fillCheckoutDetails, findOrders, placeOrder } from "./helpers/checkout";
import { PASSWORD, expect, logIn, randomIp, signUpAndVerify, test } from "./helpers/users";

// specs/009-user-profile FR-027, quickstart #16: every account task works without JavaScript.
// Logging in happens with JavaScript (the auth forms are outside this feature); the session is then
// copied into a context without it, as in admin-no-js.spec.ts.

test.describe.configure({ timeout: 180_000 });

async function withoutJs(
  browser: Browser,
  baseURL: string | undefined,
  arrange: (page: Page) => Promise<{ email: string; name: string }>,
): Promise<{ page: Page; email: string; name: string }> {
  const headers = { "X-Forwarded-For": randomIp() };
  const setup = await browser.newContext({ baseURL, extraHTTPHeaders: headers });
  const account = await arrange(await setup.newPage());
  const storageState = await setup.storageState();
  await setup.close();
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: headers, javaScriptEnabled: false, storageState });
  return { page: await context.newPage(), ...account };
}

async function verifiedCustomer(page: Page) {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  return account;
}

test("details, addresses and password work without JavaScript", async ({ browser, baseURL }) => {
  const { page, email } = await withoutJs(browser, baseURL, verifiedCustomer);

  // Personal details.
  await page.goto("/en/account");
  await page.getByLabel("Phone (optional)").fill("050 123 4567");
  await page.locator("#details").getByRole("button", { name: "Save details" }).click();
  await expect(page.locator("#details").getByRole("status")).toBeVisible();
  expect(await readPhone(email)).toBe("0501234567");

  // Add two addresses.
  for (const label of ["Home", "Office"]) {
    await page.goto("/en/account/addresses/new");
    await fillAddressForm(page, { ...SAMPLE_ADDRESS, label });
    await page.getByRole("button", { name: "Save address" }).click();
    await expect(page).toHaveURL(/\/en\/account\?notice=addressAdded/);
  }

  // Edit.
  await page.getByRole("link", { name: "Edit Office" }).click();
  await page.getByLabel("Street and building").fill("5 Office Lane");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page).toHaveURL(/notice=addressUpdated/);

  // Set default.
  await page.getByRole("button", { name: "Set Office as your default address" }).click();
  await expect(page.locator('[data-slot="saved-address"]').first()).toContainText("Office");
  let rows = await listAddresses(email);
  expect(rows.find((row) => row.is_default)?.label).toBe("Office");

  // Delete, with the confirmation step.
  await page.getByRole("button", { name: "Delete Home" }).click();
  await expect(page.locator('[data-slot="delete-confirm"]')).toBeVisible();
  await page.locator('[data-slot="delete-confirm"]').getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/notice=addressDeleted/);
  rows = await listAddresses(email);
  expect(rows.map((row) => row.label)).toEqual(["Office"]);

  // Change password.
  await page.goto("/en/account#password");
  await page.locator('input[name="currentPassword"]').fill(PASSWORD);
  await page.locator('input[name="newPassword"]').fill("no-js-password-789");
  await page.locator("#password").getByRole("button", { name: "Change password" }).click();
  await expect(page.locator("#password").getByRole("status")).toBeVisible();
  await page.context().close();
});

test("checkout picks a saved address and saves a new one without JavaScript", async ({ browser, baseURL }) => {
  const { page, email } = await withoutJs(browser, baseURL, async (setupPage) => {
    const account = await customerWithCart(setupPage, [["sunset-tulips", 1]]);
    await setupPage.goto("/en/account/addresses/new");
    await fillAddressForm(setupPage, { ...SAMPLE_ADDRESS, label: "Home" });
    await setupPage.getByRole("button", { name: "Save address" }).click();
    await expect(setupPage).toHaveURL(/notice=addressAdded/);
    await setupPage.goto("/en/account/addresses/new");
    await fillAddressForm(setupPage, { ...SAMPLE_ADDRESS, label: "Office", recipientName: "Omar Saleh" });
    await setupPage.getByRole("button", { name: "Save address" }).click();
    await expect(setupPage).toHaveURL(/notice=addressAdded/);
    return account;
  });

  // Pick "Office" with "Use this address".
  await page.goto("/en/checkout");
  const picker = page.locator('[data-slot="saved-address-picker"]');
  await picker.getByRole("radio", { name: /Office/ }).check();
  await picker.getByRole("button", { name: "Use this address" }).click();
  await expect(page).toHaveURL(/\/en\/checkout\?address=[a-z0-9]+/);
  await expect(field(page, "recipientName")).toHaveValue("Omar Saleh");
  await field(page, "deliveryDate").fill(comfortableDate());
  await chooseSlot(page, "afternoon");
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/checkout\/review$/);
  await placeOrder(page);
  expect((await findOrders(email))[0].recipient_name).toBe("Omar Saleh");

  // A new address saved from checkout (needs a cart again).
  await page.goto("/en/products/sunset-tulips");
  await page.getByRole("button", { name: "Add to cart" }).first().click();
  await page.goto("/en/checkout?address=new");
  await fillCheckoutDetails(page, { recipientName: "Nora Ali" });
  await page.getByLabel("Save to my addresses").check();
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/checkout\/review\?address=saved/);
  expect((await listAddresses(email)).map((row) => row.recipient_name)).toContain("Nora Ali");
  await page.context().close();
});
