import type { Page } from "@playwright/test";
import { expectNoEmail, linkPath, waitForEmail } from "./helpers/outbox";
import {
  PASSWORD,
  expect,
  expireEmailThrottle,
  expireResetLinks,
  failingEmail,
  fillSignUp,
  findUser,
  logIn,
  signUp,
  signUpAndVerify,
  test,
  uniqueEmail,
} from "./helpers/users";

const NEW_PASSWORD = "new-flowers-456";

/** Requests a reset link from the forgot-password page and waits for the neutral panel. */
async function requestReset(page: Page, email: string, locale: "en" | "ar" = "en"): Promise<void> {
  await page.goto(`/${locale}/forgot-password`);
  await page.getByLabel(locale === "en" ? "Email" : "البريد الإلكتروني").fill(email);
  await page.getByRole("button", { name: locale === "en" ? "Send reset link" : /رابط/ }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(email);
}

/** Requests a reset and returns the path of the emailed link. */
async function resetLinkFor(page: Page, email: string, locale: "en" | "ar" = "en"): Promise<string> {
  const before = Date.now() - 1000;
  await requestReset(page, email, locale);
  return linkPath(await waitForEmail(email, "passwordReset", { after: before }));
}

async function choosePassword(page: Page, password: string, confirm = password): Promise<void> {
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm new password").fill(confirm);
  await page.getByRole("button", { name: "Change password" }).click();
}

async function expectInvalidLink(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Link not valid");
  await expect(page.getByRole("link", { name: "Request a new link" })).toHaveAttribute(
    "href",
    "/en/forgot-password",
  );
}

test.describe("password reset (US4)", () => {
  test("known and unknown emails get the same answer; only the known one gets an email (US4-1, FR-023)", async ({
    page,
  }) => {
    const { email } = await signUpAndVerify(page);
    const unknown = uniqueEmail("nobody");
    const before = Date.now() - 1000;

    await requestReset(page, email);
    const status = page.getByRole("main").getByRole("status");
    await expect(status.getByRole("heading", { name: "Check your email" })).toBeVisible();
    const knownText = (await status.innerText()).replace(email, "{email}");

    await requestReset(page, unknown);
    expect((await status.innerText()).replace(unknown, "{email}")).toBe(knownText);

    const message = await waitForEmail(email, "passwordReset", { after: before });
    expect(message.locale).toBe("en");
    expect(message.text).toContain("This link expires in 1 hour.");
    expect(linkPath(message)).toMatch(/^\/en\/reset-password\/[^/]+$/);
    await expectNoEmail(unknown, "passwordReset", { after: before });
  });

  test("the reset email uses the request page's language (US4-2)", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    const before = Date.now() - 1000;
    await requestReset(page, email, "ar");
    const message = await waitForEmail(email, "passwordReset", { after: before });
    expect(message.locale).toBe("ar");
    expect(linkPath(message)).toMatch(/^\/ar\/reset-password\//);
  });

  test("a valid reset changes the password and logs out every browser (US4-3, US4-4, US4-7, FR-026)", async ({
    page,
    browser,
  }) => {
    const { email, name } = await signUpAndVerify(page);
    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    await logIn(other, { email });
    await expect(
      other.getByRole("banner").getByRole("button", { name: `Account menu for ${name}` }),
    ).toBeVisible();

    const link = await resetLinkFor(page, email);
    const before = Date.now() - 1000;
    await page.goto(link);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Choose a new password");
    await expect(page.getByText("At least 8 characters", { exact: true })).toBeVisible();

    // Mismatched passwords: an error, and both fields cleared (FR-025, FR-028).
    await choosePassword(page, NEW_PASSWORD, "something-else-1");
    await expect(page.getByText("The passwords do not match.")).toBeVisible();
    await expect(page.getByLabel("New password", { exact: true })).toHaveValue("");
    await expect(page.getByLabel("Confirm new password")).toHaveValue("");

    await choosePassword(page, NEW_PASSWORD);
    const status = page.getByRole("main").getByRole("status");
    await expect(status.getByRole("heading", { name: "Password changed" })).toBeVisible();
    await expect(status.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/en/login");

    const changed = await waitForEmail(email, "passwordChanged", { after: before });
    expect(changed.locale).toBe("en");
    expect(linkPath(changed)).toBe("/en/forgot-password");
    expect(changed.html).not.toMatch(/reset-password\/|verify-email\//);

    await other.reload();
    await expect(other.getByRole("banner").getByRole("link", { name: "Log in" })).toBeVisible();
    await otherContext.close();

    await page.goto("/en/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "The email or password is incorrect.",
    );
    await logIn(page, { email, password: NEW_PASSWORD });
    await expect(page).toHaveURL(/\/en$/);
  });

  test("a link works once, and only the newest link works (US4-5, FR-024)", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    const first = await resetLinkFor(page, email);

    // The 60-second wait applies to reset emails too; step around it for the second request.
    await expireEmailThrottle(email);
    const second = await resetLinkFor(page, email);
    expect(second).not.toBe(first);

    await page.goto(first);
    await expectInvalidLink(page);

    await page.goto(second);
    await choosePassword(page, NEW_PASSWORD);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Password changed");

    await page.goto(second);
    await expectInvalidLink(page);
  });

  test("an expired link shows the invalid panel and can't change the password (FR-024, SC-006)", async ({
    page,
  }) => {
    const { email } = await signUpAndVerify(page);
    const link = await resetLinkFor(page, email);

    // Open the form while the link is valid, then let it expire before submitting.
    await page.goto(link);
    await expect(page.getByLabel("New password", { exact: true })).toBeVisible();
    await expireResetLinks(email);
    await choosePassword(page, NEW_PASSWORD);
    await expectInvalidLink(page);

    await page.goto(link);
    await expectInvalidLink(page);
    await logIn(page, { email, password: PASSWORD });
  });

  test("a malformed link shows the invalid panel", async ({ page }) => {
    await page.goto("/en/reset-password/not-a-real-token");
    await expectInvalidLink(page);
  });

  test("resetting an unverified account lets it log in (US4-6)", async ({ page }) => {
    const { email } = await signUp(page);
    const link = await resetLinkFor(page, email);
    await page.goto(link);
    await choosePassword(page, NEW_PASSWORD);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Password changed");
    expect((await findUser(email))?.email_verified).toBe(true);
    await logIn(page, { email, password: NEW_PASSWORD });
  });

  test("a second request within 60 seconds must wait, for known and unknown emails alike (FR-035)", async ({
    page,
  }) => {
    const { email } = await signUpAndVerify(page);
    const unknown = uniqueEmail("nobody");

    for (const address of [email, unknown]) {
      await requestReset(page, address);
      await page.goto("/en/forgot-password");
      await page.getByLabel("Email").fill(address);
      await page.getByRole("button", { name: "Send reset link" }).click();
      await expect(page.getByRole("main").getByRole("alert")).toContainText(
        /Please wait \d+ seconds? before requesting another email\./,
      );
      await expect(page.getByRole("button", { name: "Send reset link" })).toBeDisabled();
    }
  });

  test("a failed send shows a retry message", async ({ page }) => {
    const email = failingEmail();
    await page.goto("/en/signup");
    await fillSignUp(page, { name: "Fail", email });
    await page.getByRole("button", { name: "Create account" }).click();
    await expect.poll(async () => (await findUser(email)) !== null).toBe(true);

    await page.goto("/en/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "We couldn't send the email. Please try again.",
    );
    await expect(page.getByLabel("Email")).toHaveValue(email);
  });

  test("a logged-in user can open and complete a reset link", async ({ page, browser }) => {
    const { email } = await signUpAndVerify(page);
    const link = await resetLinkFor(page, email);
    await logIn(page, { email });

    await page.goto(link);
    await choosePassword(page, NEW_PASSWORD);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Password changed");
    await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toBeVisible();

    const fresh = await (await browser.newContext()).newPage();
    await logIn(fresh, { email, password: NEW_PASSWORD });
    await fresh.context().close();
  });
});
