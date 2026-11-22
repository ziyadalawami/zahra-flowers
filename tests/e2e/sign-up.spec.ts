import { listEmails, linkPath, waitForEmail } from "./helpers/outbox";
import {
  PASSWORD,
  expect,
  failingEmail,
  fillSignUp,
  findUser,
  signUp,
  signUpAndVerify,
  signVerificationToken,
  test,
  uniqueEmail,
} from "./helpers/users";

test.describe("sign up and verify (US1)", () => {
  test("valid sign-up shows the check-your-email panel and sends an English email (US1-1, US1-2)", async ({
    page,
  }) => {
    const before = Date.now() - 1000;
    const { email } = await signUp(page, { name: "Sara Ahmed" });

    const status = page.getByRole("status");
    await expect(status.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await expect(status).toContainText(`We sent a link to ${email}`);

    const user = await findUser(email);
    expect(user?.email_verified).toBe(false);
    expect(user?.locale).toBe("en");

    const message = await waitForEmail(email, "verification", { after: before });
    expect(message.locale).toBe("en");
    expect(message.subject).toBe("Confirm your email address");
    // Names are wrapped in Unicode isolates (specs/014-order-emails, isolate()).
    expect(message.text).toContain("Hi ⁨Sara Ahmed⁩,");
    expect(message.text).toContain("This link expires in 24 hours.");
    expect(linkPath(message)).toMatch(/^\/en\/verify-email\/[^/]+$/);
  });

  test("the link verifies the account without logging in (US1-3, FR-009), and works once", async ({
    page,
  }) => {
    const { email } = await signUpAndVerify(page);

    await expect(page.getByRole("link", { name: "Log in" }).last()).toHaveAttribute("href", "/en/login");
    expect((await findUser(email))?.email_verified).toBe(true);
    await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toBeVisible();

    const [message] = await listEmails(email, "verification");
    await page.goto(linkPath(message));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Already verified");
  });

  test("an existing email, in capitals, shows 'already exists' with next steps (US1-4, FR-003, FR-007)", async ({
    page,
  }) => {
    const { email } = await signUp(page);
    await page.goto("/en/signup");
    await fillSignUp(page, { name: "Someone", email: `  ${email.toUpperCase()} ` });
    await page.getByRole("button", { name: "Create account" }).click();

    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toContainText("An account with this email already exists.");
    await expect(alert.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/en/login");
    await expect(alert.getByRole("link", { name: "Reset your password" })).toHaveAttribute(
      "href",
      "/en/forgot-password",
    );
    // The existing account is unverified, so a resend is offered too.
    await expect(alert.getByRole("button", { name: "Resend verification email" })).toBeVisible();
    expect((await findUser(email))?.name).toBe("Sara");
  });

  test("a verified existing email does not offer a resend", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    await page.goto("/en/signup");
    await fillSignUp(page, { name: "Someone", email });
    await page.getByRole("button", { name: "Create account" }).click();

    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toContainText("An account with this email already exists.");
    await expect(alert.getByRole("button", { name: "Resend verification email" })).toHaveCount(0);
  });

  test("invalid fields show errors next to them and keep entries except the password (US1-5, FR-028)", async ({
    page,
  }) => {
    await page.goto("/en/signup");
    await fillSignUp(page, { name: "  ", email: "not-an-email", password: "short" });
    await page.getByRole("button", { name: "Create account" }).click();

    const name = page.getByLabel("Name");
    const email = page.getByLabel("Email");
    const password = page.getByLabel("Password", { exact: true });
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Enter your name.")).toBeVisible();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(password).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Use at least 8 characters.")).toBeVisible();

    await expect(email).toHaveValue("not-an-email");
    await expect(password).toHaveValue("");
    await expect(page.getByText("At least 8 characters", { exact: true })).toBeVisible();
  });

  test("the password field can be shown and hidden (FR-005)", async ({ page }) => {
    await page.goto("/en/signup");
    const password = page.getByLabel("Password", { exact: true });
    await password.fill("secret-value");
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await expect(page.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
  });

  test("a tampered token shows the invalid-link panel with status 200", async ({ page }) => {
    const response = await page.goto("/en/verify-email/not-a-real-token");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Link not valid");
    await expect(page.getByRole("button", { name: "Send a new link" })).toBeVisible();
  });

  test("a forged token for a verified account reveals nothing (FR-035)", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    const user = await findUser(email);
    const now = Math.floor(Date.now() / 1000);
    const forged = signVerificationToken(
      { email, userId: user?.id, iat: now, exp: now + 3600 },
      "attacker-guessed-secret",
    );
    await page.goto(`/en/verify-email/${forged}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Link not valid");
  });

  test("an expired link offers a new one, prefilled (US1-6)", async ({ page }) => {
    const { email } = await signUp(page);
    const user = await findUser(email);
    const now = Math.floor(Date.now() / 1000);
    const expired = signVerificationToken({ email, userId: user?.id, iat: now - 90_000, exp: now - 3600 });

    await page.goto(`/en/verify-email/${expired}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Link expired");
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await expect(page.getByRole("button", { name: "Send a new link" })).toBeVisible();
  });

  test("a send failure keeps the account and offers a resend", async ({ page }) => {
    const email = failingEmail();
    await page.goto("/en/signup");
    await fillSignUp(page, { name: "Sara", email, password: PASSWORD });
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("main").getByRole("alert")).toContainText("We couldn't send the email. Please try again.");
    await expect(page.getByRole("button", { name: "Resend email" })).toBeVisible();
    expect(await findUser(email)).not.toBeNull();
  });

  test("double-clicking submit creates one account and sends one email", async ({ page }) => {
    const email = uniqueEmail();
    const before = Date.now() - 1000;
    await page.goto("/en/signup");
    await fillSignUp(page, { name: "Sara", email });
    await page.getByRole("button", { name: "Create account" }).dblclick();

    await expect(page.getByRole("status")).toContainText(email);
    await waitForEmail(email, "verification", { after: before });
    await page.waitForTimeout(1500);
    expect(await listEmails(email, "verification")).toHaveLength(1);
  });

  test("Arabic sign-up sends an Arabic, right-to-left email", async ({ page }) => {
    const before = Date.now() - 1000;
    const { email } = await signUp(page, { locale: "ar", name: "سارة" });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    const message = await waitForEmail(email, "verification", { after: before });
    expect(message.locale).toBe("ar");
    expect(message.html).toContain('dir="rtl"');
    expect(message.text).toContain("مرحباً ⁨سارة");
    expect(linkPath(message)).toMatch(/^\/ar\/verify-email\//);
    expect((await findUser(email))?.locale).toBe("ar");
  });
});
