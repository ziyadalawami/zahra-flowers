import { addAddressViaUi, fillAddressForm, insertAddresses, listAddresses, SAMPLE_ADDRESS } from "./helpers/account";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { expect, logIn, signUpAndVerify, test } from "./helpers/users";

// specs/009-user-profile US2: saved addresses on the account page (FR-009–FR-014, SC-003, SC-004).

test.describe.configure({ timeout: 120_000 });

async function newCustomer(page: Parameters<typeof signUpAndVerify>[0]) {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  return account;
}

function cards(page: Parameters<typeof signUpAndVerify>[0]) {
  return page.locator('[data-slot="saved-address"]');
}

async function expectOneDefault(email: string, label: string) {
  const rows = await listAddresses(email);
  const defaults = rows.filter((row) => row.is_default);
  expect(defaults, "exactly one default (FR-012)").toHaveLength(1);
  expect(defaults[0].label).toBe(label);
}

test("add, set default, edit and delete keep exactly one default", async ({ page }) => {
  const account = await newCustomer(page);

  await page.goto("/en/account");
  await expect(page.locator("#addresses")).toContainText("You have no saved addresses yet.");

  // The first address becomes the default (US2-2).
  await addAddressViaUi(page, { label: "Home" });
  await expect(page.locator("#addresses").getByRole("status")).toHaveText("The address was added.");
  await expectOneDefault(account.email, "Home");

  await addAddressViaUi(page, { label: "أمي", recipientName: "فاطمة", addressStreet: "شارع الورد ١٢" });
  await addAddressViaUi(page, { label: "Office", addressStreet: "1 Office Park" });

  // Default first, then newest first (FR-013).
  await expect(cards(page).getByRole("heading", { level: 3 })).toHaveText(["Home", "Office", "أمي"]);
  await expect(cards(page).first()).toContainText("Default");

  // Set the Arabic one as default (US2-5).
  await page.getByRole("button", { name: "Set أمي as your default address" }).click();
  await expect(cards(page).getByRole("heading", { level: 3 })).toHaveText(["أمي", "Office", "Home"]);
  await expectOneDefault(account.email, "أمي");

  // Edit (US2-3).
  await page.getByRole("link", { name: "Edit Office" }).click();
  await expect(page).toHaveURL(/\/en\/account\/addresses\/[a-z0-9]+$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByLabel("Street and building")).toHaveValue("1 Office Park");
  await fillAddressForm(page, { addressStreet: "2 Office Park", label: "Work" });
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.locator("#addresses").getByRole("status")).toHaveText("The address was updated.");
  await expect(cards(page).filter({ hasText: "Work" })).toContainText("2 Office Park");
  await expectOneDefault(account.email, "أمي");

  // Delete asks first; "Keep" cancels (US2-4).
  await page.getByRole("button", { name: "Delete أمي" }).click();
  const question = page.getByText("Delete أمي? This can't be undone.");
  await expect(question).toBeFocused();
  await page.getByRole("button", { name: "Keep" }).click();
  await expect(question).toBeHidden();
  expect(await listAddresses(account.email)).toHaveLength(3);

  // Deleting the default makes the newest remaining one the default and says so (US2-6).
  await page.getByRole("button", { name: "Delete أمي" }).click();
  await page.locator('[data-slot="delete-confirm"]').getByRole("button", { name: "Delete" }).click();
  await expect(page.locator("#addresses").getByRole("status")).toHaveText(
    "The address was deleted. Work is now your default address.",
  );
  await expect(cards(page).getByRole("heading", { level: 3 })).toHaveText(["Work", "Home"]);
  await expectOneDefault(account.email, "Work");

  // Deleting a non-default address leaves the default alone.
  await page.getByRole("button", { name: "Delete Home" }).click();
  await page.locator('[data-slot="delete-confirm"]').getByRole("button", { name: "Delete" }).click();
  await expect(page.locator("#addresses").getByRole("status")).toHaveText("The address was deleted.");
  await expectOneDefault(account.email, "Work");
});

test("invalid address fields show checkout's messages and keep what was typed", async ({ page }) => {
  await newCustomer(page);
  await page.goto("/en/account/addresses/new");
  await fillAddressForm(page, { ...SAMPLE_ADDRESS, label: "a".repeat(41), recipientName: " ", recipientPhone: "12" });
  await page.getByRole("button", { name: "Save address" }).click();

  await expect(page.getByText("Please keep this to 40 characters or fewer.")).toBeVisible();
  await expect(page.getByText("This field is required.")).toBeVisible();
  await expect(page.getByText("Enter a phone number with 7 to 15 digits, optionally starting with +.")).toBeVisible();
  await expect(page.getByLabel("Label (optional)")).toBeFocused();
  await expect(page.getByLabel("Street and building")).toHaveValue(SAMPLE_ADDRESS.addressStreet);
});

test("at 10 addresses, adding is replaced by the limit message", async ({ page }) => {
  const account = await newCustomer(page);
  await insertAddresses(account.email, 10);

  await page.goto("/en/account");
  await expect(cards(page)).toHaveCount(10);
  await expect(page.getByRole("link", { name: "Add address" })).toHaveCount(0);
  await expect(page.locator('[data-slot="address-limit"]')).toContainText("You have 10 saved addresses");

  await page.goto("/en/account/addresses/new");
  await expect(page.locator('[data-slot="address-limit"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Save address" })).toHaveCount(0);
});

test("another customer's address is not found and can't be changed", async ({ page, browser }) => {
  const owner = await newCustomer(page);
  const [addressId] = await insertAddresses(owner.email, 1);

  const otherContext = await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": "10.9.9.9" } });
  const other = await otherContext.newPage();
  const intruder = await signUpAndVerify(other);
  await logIn(other, { email: intruder.email });

  const response = await other.goto(`/en/account/addresses/${addressId}`);
  expect(response?.status()).toBe(404);

  // Posting the other customer's id through a real form behaves like a vanished address.
  await insertAddresses(intruder.email, 1);
  await other.goto("/en/account");
  await other.locator('[data-slot="saved-address"] input[name="addressId"]').first().evaluate((input, id) => {
    (input as HTMLInputElement).value = id;
  }, addressId);
  await other.getByRole("button", { name: /^Delete / }).first().click();
  await other.locator('[data-slot="delete-confirm"] input[name="addressId"]').evaluate((input, id) => {
    (input as HTMLInputElement).value = id;
  }, addressId);
  await other.locator('[data-slot="delete-confirm"]').getByRole("button", { name: "Delete" }).click();
  await expect(other.locator("#addresses").getByRole("status")).toHaveText(
    "This address no longer exists. Here are your current saved addresses.",
  );
  expect(await listAddresses(owner.email)).toHaveLength(1);
  await otherContext.close();
});

test("the address pages have no serious accessibility issues in English and Arabic", async ({ page }) => {
  await newCustomer(page);
  await addAddressViaUi(page, { label: "Home" });

  for (const locale of ["en", "ar"] as const) {
    await page.goto(`/${locale}/account`);
    await expectNoSeriousA11yIssues(page);
    await page.goto(`/${locale}/account/addresses/new`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expectNoSeriousA11yIssues(page);
  }

  // During a delete confirmation.
  await page.goto("/en/account");
  await page.getByRole("button", { name: "Delete Home" }).click();
  await expect(page.locator('[data-slot="delete-confirm"]')).toBeVisible();
  await expectNoSeriousA11yIssues(page);
});
