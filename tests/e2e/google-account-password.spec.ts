import type { Page } from "@playwright/test";
import { loginWithFakeGoogle, providerIds, uniqueGoogleSub } from "./helpers/google";
import { linkPath, waitForEmail } from "./helpers/outbox";
import { PASSWORD, expect, logIn, signUpAndVerify, test, uniqueEmail } from "./helpers/users";

// specs/021-google-login US4: a Google-only account adds a password through the reset email
// (clarification 4, FR-022, FR-023).

test.describe.configure({ timeout: 120_000 });

const NEW_PASSWORD = "garden-pass-789";

async function choosePassword(page: Page, password: string): Promise<void> {
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm new password").fill(password);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("main").getByRole("status").getByRole("heading", { name: "Password changed" })).toBeVisible();
}

async function tryPasswordLogin(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/en/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

test("a Google-only account sets a password from My account, then logs in with it (US4-1, US4-2)", async ({
  page,
  context,
}) => {
  const email = uniqueEmail("google-pw");
  const sub = uniqueGoogleSub();
  await loginWithFakeGoogle(page, { email, sub, name: "Yara", locale: "ar" });
  await page.goto("/en/account");

  const section = page.locator("#password");
  await expect(section.getByRole("heading", { name: "Password" })).toBeVisible();
  await expect(section).toContainText("You log in with Google.");
  await expect(page.getByLabel("Current password")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Sections of this page" })).not.toContainText("Change password");

  // A password login fails before any password is set (FR-023).
  await context.clearCookies();
  await tryPasswordLogin(page, email, PASSWORD);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("The email or password is incorrect.");
  await loginWithFakeGoogle(page, { email, sub, name: "Yara" });

  const before = Date.now() - 1000;
  await page.goto("/en/account");
  await page.getByRole("button", { name: "Set a password" }).click();
  await expect(section.getByRole("status")).toContainText(`We sent a link to ${email}. It works for 1 hour.`);
  const reset = await waitForEmail(email, "passwordReset", { after: before });
  // The page's language, not the account's (FR-021).
  expect(reset.locale).toBe("en");

  // A second request within 60 seconds is refused.
  await page.getByRole("button", { name: "Set a password" }).click();
  await expect(section.getByRole("alert")).toContainText("Please wait");

  await page.goto(linkPath(reset));
  await choosePassword(page, NEW_PASSWORD);
  expect(await providerIds(email)).toEqual(["credential", "google"]);

  await context.clearCookies();
  await logIn(page, { email, password: NEW_PASSWORD });
  await page.goto("/en/account");
  await expect(page.getByLabel("Current password")).toBeVisible();
});

test("an account with a password still sees the change-password form (FR-022)", async ({ page }) => {
  const { email } = await signUpAndVerify(page);
  await logIn(page, { email });
  await page.goto("/en/account");
  await expect(page.getByLabel("Current password")).toBeVisible();
  await expect(page.getByRole("button", { name: "Set a password" })).toHaveCount(0);
});
