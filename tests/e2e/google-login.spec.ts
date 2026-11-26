import { ageSessions, signUpAdminAndLogIn } from "./helpers/admin";
import { addFromProductPage, cartCount } from "./helpers/cart";
import {
  GOOGLE_ERRORS,
  answerFakeGoogle,
  countUsers,
  googleAccounts,
  loginWithFakeGoogle,
  openFakeGoogle,
  providerIds,
  uniqueGoogleSub,
} from "./helpers/google";
import { expectNoEmail, waitForEmail } from "./helpers/outbox";
import {
  PASSWORD,
  expect,
  failingEmail,
  findUser,
  logIn,
  signUp,
  signUpAndVerify,
  sql,
  test,
  uniqueEmail,
} from "./helpers/users";
import { savedSlugs } from "./helpers/wishlist";

// specs/021-google-login US1 (new customers) and US2 (linking existing accounts), against the
// stand-in Google page (`GOOGLE_LOGIN=fake`, research R13). Each test uses fresh accounts.

test.describe.configure({ timeout: 120_000 });

const ROSE = "blush-rose-posy";

test.describe("new customers (US1)", () => {
  test("Google on the login page creates a verified account and logs in (US1-1, FR-008, FR-010)", async ({ page }) => {
    const email = uniqueEmail("google");
    const before = Date.now() - 1000;
    await loginWithFakeGoogle(page, { email, name: "  Noura  " });

    await expect(page).toHaveURL(/\/en$/);
    await expect(page.getByRole("banner").getByRole("button", { name: "Account menu for Noura" })).toBeVisible();
    const user = await findUser(email);
    expect(user).toMatchObject({ name: "Noura", email_verified: true, locale: "en" });
    expect(await providerIds(email)).toEqual(["google"]);
    // No verification email, no "Google login was added" email for a new account (FR-009, FR-013).
    await expectNoEmail(email, "verification", { after: before });
    await expectNoEmail(email, "googleLinked", { after: before, waitMs: 0 });
  });

  test("the store keeps no Google tokens (FR-024)", async ({ page }) => {
    const email = uniqueEmail("google");
    await loginWithFakeGoogle(page, { email, name: "Hala" });
    const [row] = await googleAccounts(email);
    expect(row).toMatchObject({ access_token: null, refresh_token: null, id_token: null });
  });

  test("an empty Google name falls back to the email's first part (FR-011)", async ({ page }) => {
    const email = uniqueEmail("noname");
    await loginWithFakeGoogle(page, { email, name: "" });
    expect((await findUser(email))?.name).toBe(email.split("@")[0]);
  });

  test("Google from the Arabic sign-up page makes an Arabic account and returns in Arabic (FR-021)", async ({ page }) => {
    const email = uniqueEmail("google-ar");
    await loginWithFakeGoogle(page, { email, name: "ريم", locale: "ar", from: "signup" });
    await expect(page).toHaveURL(/\/ar$/);
    expect((await findUser(email))?.locale).toBe("ar");
  });

  test("the same Google account logs in again without a second account (US1-3)", async ({ page, context }) => {
    const email = uniqueEmail("google");
    const sub = uniqueGoogleSub();
    await loginWithFakeGoogle(page, { email, sub, name: "Dana" });
    await context.clearCookies();
    await loginWithFakeGoogle(page, { email, sub, name: "Dana" });
    await expect(page).toHaveURL(/\/en$/);
    expect(await countUsers(email)).toBe(1);
    expect(await providerIds(email)).toEqual(["google"]);
  });

  test("returns to the page that sent the customer, keeps the guest cart and the heart (FR-016)", async ({ page }) => {
    await addFromProductPage(page, ROSE, 2);
    const email = uniqueEmail("google");
    const view = "/en/shop?color=pink";
    await loginWithFakeGoogle(page, {
      email,
      name: "Lina",
      startUrl: `/en/login?reason=wishlist&next=${encodeURIComponent(view)}&wishlist=${ROSE}`,
    });
    await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe(view);
    expect(await cartCount(page)).toBe(2);
    await expect.poll(() => savedSlugs(email)).toEqual([ROSE]);
  });

  test("cancelling on Google returns to the same page with a message (FR-020)", async ({ page }) => {
    await page.goto("/en/signup");
    await openFakeGoogle(page, { from: "signup" });
    await answerFakeGoogle(page, { email: uniqueEmail(), decision: "cancel" });
    await expect(page).toHaveURL(/\/en\/signup\?google=cancelled$/);
    await expect(page.locator('[data-slot="alert"]')).toContainText(GOOGLE_ERRORS.cancelled);
  });

  test("a Google email that Google hasn't verified is refused (FR-012)", async ({ page }) => {
    const email = uniqueEmail("unverified-google");
    await page.goto("/en/login");
    await openFakeGoogle(page);
    await answerFakeGoogle(page, { email, emailVerified: false });
    await expect(page).toHaveURL(/\/en\/login\?google=emailNotVerified$/);
    await expect(page.locator('[data-slot="alert"]')).toContainText(GOOGLE_ERRORS.emailNotVerified);
    expect(await countUsers(email)).toBe(0);
  });

  test("an unknown error code shows the general message and is never echoed", async ({ page }) => {
    await page.goto("/en/login/google?error=%3Cscript%3Eecho-probe-7q");
    await expect(page).toHaveURL(/\/en\/login\?google=failed$/);
    await expect(page.locator('[data-slot="alert"]')).toContainText(GOOGLE_ERRORS.failed);
    await expect(page.locator("body")).not.toContainText("echo-probe-7q");
  });
});

test.describe("existing accounts (US2)", () => {
  test("a verified email account is linked, keeps its password and gets one email (US2-1, FR-013)", async ({ page, context }) => {
    const account = await signUpAndVerify(page, { name: "Maha", locale: "ar" });
    await context.clearCookies();
    const before = Date.now() - 1000;

    await loginWithFakeGoogle(page, { email: account.email, name: "Someone Else" });
    await expect(page).toHaveURL(/\/en$/);
    expect(await countUsers(account.email)).toBe(1);
    expect(await providerIds(account.email)).toEqual(["credential", "google"]);
    // The account keeps its own name and language (FR-014).
    expect(await findUser(account.email)).toMatchObject({ name: "Maha", locale: "ar" });

    const email = await waitForEmail(account.email, "googleLinked", { after: before });
    expect(email.locale).toBe("ar");

    // The password still works.
    await context.clearCookies();
    await logIn(page, { email: account.email, password: PASSWORD });
  });

  test("an unverified account is verified and its password removed (clarification 2)", async ({ page, context }) => {
    const account = await signUp(page, { name: "Rana" });
    await context.clearCookies();
    await loginWithFakeGoogle(page, { email: account.email, name: "Rana" });
    await expect(page).toHaveURL(/\/en$/);
    expect((await findUser(account.email))?.email_verified).toBe(true);
    expect(await providerIds(account.email)).toEqual(["google"]);

    // The password set before linking no longer works.
    await context.clearCookies();
    await page.goto("/en/login");
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page.locator('[data-slot="alert"]')).toContainText("The email or password is incorrect.");
  });

  test("a second Google account for the same email is refused (FR-015)", async ({ page, context }) => {
    const email = uniqueEmail("google");
    await loginWithFakeGoogle(page, { email, name: "Sama" });
    await context.clearCookies();

    await page.goto("/en/login");
    await openFakeGoogle(page);
    await answerFakeGoogle(page, { email, sub: uniqueGoogleSub() });
    await expect(page).toHaveURL(/\/en\/login\?google=accountMismatch$/);
    await expect(page.locator('[data-slot="alert"]')).toContainText(GOOGLE_ERRORS.accountMismatch);
    expect(await googleAccounts(email)).toHaveLength(1);
  });

  test("linking still succeeds when the email can't be sent (FR-013)", async ({ page, context }) => {
    // No verification email can reach this address, so the account is verified directly.
    const { email } = await signUp(page, { email: failingEmail() });
    await sql("update users set email_verified = true where email = $1", [email]);
    await context.clearCookies();
    await loginWithFakeGoogle(page, { email, name: "Nada" });
    await expect(page).toHaveURL(/\/en$/);
    expect(await providerIds(email)).toEqual(["credential", "google"]);
  });

  test("an admin asked to log in again can do so with Google, and the old session ends (FR-017)", async ({ page }) => {
    const admin = await signUpAdminAndLogIn(page);
    await ageSessions(admin.email, 13);
    await page.goto("/en/admin/products");
    await expect(page).toHaveURL(/\/en\/login\?/);

    await openFakeGoogle(page);
    await answerFakeGoogle(page, { email: admin.email, name: "Admin" });
    await expect(page).toHaveURL(/\/en\/admin\/products$/);
    await expect
      .poll(async () => {
        const [{ count }] = await sql<{ count: string }>(
          "select count(*) from sessions where user_id = $1 and created_at < now() - interval '12 hours'",
          [admin.id],
        );
        return Number(count);
      })
      .toBe(0);
  });
});
