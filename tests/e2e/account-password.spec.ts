import type { Browser, Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { listEmails, waitForEmail } from "./helpers/outbox";
import { PASSWORD, countSessions, expect, logIn, randomIp, signUpAndVerify, test } from "./helpers/users";

// specs/009-user-profile US4: change password (FR-020–FR-025, SC-005). Needs EMAIL_TRANSPORT=file.

test.describe.configure({ timeout: 150_000 });

const NEW_PASSWORD = "new-flowers-456";

async function changePassword(page: Page, current: string, next: string, locale: "en" | "ar" = "en") {
  // A fresh load each time: going to the same URL with only a hash would keep the last answer on screen.
  await page.goto("about:blank");
  await page.goto(`/${locale}/account#password`);
  const section = page.locator("#password");
  await section.locator('input[name="currentPassword"]').fill(current);
  await section.locator('input[name="newPassword"]').fill(next);
  await section.locator('button[type="submit"]').click();
}

/** A second browser logged in to the same account with its own session. */
async function secondBrowser(browser: Browser, baseURL: string, email: string, password = PASSWORD) {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  await logIn(page, { email, password });
  return { context, page };
}

function headerLogIn(page: Page) {
  return page.getByRole("banner").getByRole("link", { name: "Log in" }).first();
}

test("changing the password keeps this browser, logs out the other and sends an email", async ({ page, browser, baseURL }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const other = await secondBrowser(browser, baseURL ?? "", account.email);
  expect(await countSessions(account.email)).toBe(2);

  const before = Date.now() - 1000;
  await changePassword(page, PASSWORD, NEW_PASSWORD);
  await expect(page.locator("#password").getByRole("status")).toHaveText(
    "Your password was changed. You've been logged out on your other devices.",
  );
  expect(await countSessions(account.email)).toBe(1);

  // This browser stays logged in.
  await page.reload();
  await expect(page).toHaveURL(/\/en\/account/);
  await expect(page.locator("#details")).toContainText(account.email);

  // The other browser is logged out on its next navigation.
  await other.page.goto("/en");
  await expect(headerLogIn(other.page)).toBeVisible();
  await other.context.close();

  // The email: page language, the time line, the forgot-password link, no password.
  const email = await waitForEmail(account.email, "passwordChanged", { after: before });
  expect(email.locale).toBe("en");
  expect(email.text).toMatch(/This happened on .+\./);
  expect(email.links).toHaveLength(1);
  expect(new URL(email.links[0]).pathname).toBe("/en/forgot-password");
  expect(email.text).not.toContain(NEW_PASSWORD);
  expect(email.html).not.toContain(NEW_PASSWORD);

  // Old password fails, new one works.
  const check = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const checkPage = await check.newPage();
  await checkPage.goto("/en/login");
  await checkPage.getByLabel("Email").fill(account.email);
  await checkPage.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await checkPage.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(checkPage.getByRole("alert")).toBeVisible();
  await logIn(checkPage, { email: account.email, password: NEW_PASSWORD });
  await check.close();
});

test("the email uses the page's language, not the sign-up language", async ({ page }) => {
  const account = await signUpAndVerify(page, { locale: "ar" });
  await logIn(page, { email: account.email });
  const before = Date.now() - 1000;
  await changePassword(page, PASSWORD, NEW_PASSWORD, "en");
  await expect(page.locator("#password").getByRole("status")).toBeVisible();
  const email = await waitForEmail(account.email, "passwordChanged", { after: before });
  expect(email.locale).toBe("en");
  expect(email.subject).toBe("Your password was changed");
});

test("wrong or unchanged passwords are refused and the fields are cleared", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });

  await changePassword(page, "not-my-password", NEW_PASSWORD);
  const section = page.locator("#password");
  await expect(section.getByText("Your current password is incorrect.")).toBeVisible();
  await expect(section.locator('input[name="currentPassword"]')).toHaveValue("");
  await expect(section.locator('input[name="newPassword"]')).toHaveValue("");
  await expect(section.locator('input[name="currentPassword"]')).toBeFocused();

  await changePassword(page, PASSWORD, PASSWORD);
  await expect(section.getByText("Choose a password different from your current one.")).toBeVisible();

  expect(await listEmails(account.email, "passwordChanged")).toHaveLength(0);
});

test("five wrong current passwords block changing, but login still works", async ({ page, browser, baseURL }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });

  for (let attempt = 0; attempt < 5; attempt += 1) {
    await changePassword(page, `wrong-password-${attempt}`, NEW_PASSWORD);
    await expect(page.locator("#password").getByText("Your current password is incorrect.")).toBeVisible();
  }
  // Even the right password is refused now.
  await changePassword(page, PASSWORD, NEW_PASSWORD);
  await expect(page.locator("#password").getByRole("alert")).toContainText("Too many attempts. Try again in 15 minutes.");

  const other = await secondBrowser(browser, baseURL ?? "", account.email);
  await expect(other.page).not.toHaveURL(/\/login/);
  await other.context.close();
});

test("an admin who changes the password stays in the admin panel here and is logged out elsewhere", async ({
  page,
  browser,
  baseURL,
}) => {
  const admin = await signUpAdminAndLogIn(page);
  const other = await secondBrowser(browser, baseURL ?? "", admin.email);

  await changePassword(page, PASSWORD, NEW_PASSWORD);
  await expect(page.locator("#password").getByRole("status")).toBeVisible();
  await page.goto("/en/admin");
  await expect(page).toHaveURL(/\/en\/admin$/);

  await other.page.goto("/en/admin");
  await expect(other.page).toHaveURL(/\/en\/login/);
  await other.context.close();
});

test("the password section has no serious accessibility issues in English and Arabic", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  for (const locale of ["en", "ar"] as const) {
    await changePassword(page, "not-my-password", NEW_PASSWORD, locale);
    await expect(page.locator("#password [role='alert'], #password [id$='-error']").first()).toBeVisible();
    await expectNoSeriousA11yIssues(page);
  }
});
