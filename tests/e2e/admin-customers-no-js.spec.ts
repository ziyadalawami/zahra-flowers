import { randomBytes } from "node:crypto";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { insertCustomer } from "./helpers/customers";
import { expect, test } from "./helpers/users";

// specs/019-admin-customers-formatting FR-010: search, sort, clear and the customer page work
// without JavaScript (plain GET form and links).

test.describe.configure({ timeout: 120_000 });

test("search, sort and open a customer without JavaScript", async ({ browser }) => {
  const tag = `t${randomBytes(4).toString("hex")}`;
  const email = `nojs.${tag}@example.com`;
  await insertCustomer({ name: `NoScript ${tag}`, email });

  // Log in with JavaScript (the auth forms need it), then reuse the session without it.
  const setup = await browser.newContext();
  const setupPage = await setup.newPage();
  await signUpAdminAndLogIn(setupPage);
  const storageState = await setup.storageState();
  await setup.close();

  const context = await browser.newContext({ javaScriptEnabled: false, storageState });
  const page = await context.newPage();
  await page.goto("/en/admin/customers");
  await page.getByLabel("Search by name or email").fill(tag);
  await page.locator('[data-slot="customer-list-filters"]').getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/admin/customers\\?q=${tag}$`));
  const result = page.locator(`[data-slot="admin-customer-row"][data-customer-email="${email}"]:visible`);
  await expect(result).toHaveCount(1);

  await page.getByRole("link", { name: "Highest spending" }).click();
  await expect(page).toHaveURL(new RegExp(`q=${tag}&sort=spent`));
  await expect(result).toHaveCount(1);

  await page.getByRole("link", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/en\/admin\/customers\?sort=spent$/);

  await page.goto(`/en/admin/customers?q=${tag}`);
  await result.getByRole("link", { name: `NoScript ${tag}` }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`NoScript ${tag}`);
  await context.close();
});
