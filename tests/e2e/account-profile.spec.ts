import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { expect, logIn, signUpAndVerify, sql, test } from "./helpers/users";

// specs/009-user-profile US1: edit name and phone on "My account" (FR-001–FR-007).

test.describe.configure({ timeout: 90_000 });

async function readPhone(email: string): Promise<string | null> {
  const [row] = await sql<{ phone: string | null }>("select phone from users where email = $1", [email]);
  return row.phone;
}

test("My account opens from the menu and saves an Arabic name and a phone", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });

  await page.goto("/en");
  await page.getByRole("banner").getByRole("button", { name: `Account menu for ${account.name}` }).click();
  await page.getByRole("menuitem", { name: "My account" }).click();
  await expect(page).toHaveURL(/\/en\/account$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My account");
  for (const heading of ["Personal details", "Saved addresses", "Change password"]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  // Not indexed (FR-003).
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  // The email is shown, never as an editable field (FR-006).
  const details = page.locator("#details");
  await expect(details).toContainText(account.email);
  await expect(details.getByRole("textbox", { name: "Email" })).toHaveCount(0);
  await expect(details.getByLabel("Name")).toHaveValue(account.name);

  await details.getByLabel("Name").fill("سارة أحمد");
  await details.getByLabel("Phone (optional)").fill("٠٥٠ ١٢٣ ٤٥٦٧");
  await details.getByRole("button", { name: "Save details" }).click();

  await expect(details.getByRole("status")).toHaveText("Your details were saved.");
  // The header shows the new name without a reload (FR-007).
  await expect(page.getByRole("banner").getByRole("button", { name: "Account menu for سارة أحمد" })).toBeVisible();
  await expect(details.getByLabel("Phone (optional)")).toHaveValue("0501234567");
  expect(await readPhone(account.email)).toBe("0501234567");

  // Clearing the phone removes it.
  await details.getByLabel("Phone (optional)").fill("");
  await details.getByRole("button", { name: "Save details" }).click();
  await expect(details.getByRole("status")).toBeVisible();
  await expect.poll(() => readPhone(account.email)).toBeNull();
});

test("invalid details are refused next to the fields and kept", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  await page.goto("/en/account");

  const details = page.locator("#details");
  await details.getByLabel("Name").fill("   ");
  await details.getByLabel("Phone (optional)").fill("12");
  await details.getByRole("button", { name: "Save details" }).click();

  await expect(details.getByText("Enter your name.")).toBeVisible();
  await expect(details.getByText("Enter a phone number with 7 to 15 digits, optionally starting with +.")).toBeVisible();
  await expect(details.getByLabel("Name")).toBeFocused();
  await expect(details.getByLabel("Phone (optional)")).toHaveValue("12");
  const [row] = await sql<{ name: string }>("select name from users where email = $1", [account.email]);
  expect(row.name).toBe(account.name);
});

test("a logged-out visitor is sent to log in and comes back to the account page", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await page.goto("/en/account");
  await expect(page).toHaveURL(/\/en\/login\?/);
  await expect(page.getByRole("status")).toHaveText("Please log in to see your account.");

  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/account$/);
});

test("the account page has no serious accessibility issues in English and Arabic", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });

  await page.goto("/en/account");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My account");
  await expectNoSeriousA11yIssues(page);

  await page.goto("/ar/account");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("حسابي");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSeriousA11yIssues(page);
});
