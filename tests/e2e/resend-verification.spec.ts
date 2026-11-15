import type { Locator, Page } from "@playwright/test";
import { expectNoEmail, linkPath, listEmails, waitForEmail } from "./helpers/outbox";
import {
  PASSWORD,
  expect,
  expireEmailThrottle,
  fillSignUp,
  findUser,
  setEmailThrottleAge,
  signUp,
  signUpAndVerify,
  signVerificationToken,
  test,
  uniqueEmail,
} from "./helpers/users";

const NEUTRAL = "If this address needs verifying, we've sent a new link.";
const WAIT = /Please wait \d+ seconds? before requesting another email\./;

function main(page: Page): Locator {
  return page.getByRole("main");
}

/** Sends a resend request from the invalid-link page, which has an email field. */
async function resendFromInvalidPage(page: Page, email: string): Promise<void> {
  await page.goto("/en/verify-email/not-a-real-token");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Link not valid");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send a new link" }).click();
}

test.describe("resend verification (US5)", () => {
  test("a resend sends a new link; only the newest link works (US5-1, FR-008)", async ({ page }) => {
    const { email } = await signUp(page);
    const first = await waitForEmail(email, "verification");
    // Real resends are at least 60 s apart; the newest-link check allows 5 s of clock skew
    // (verify-token.ts), so leave a real gap before skipping the rest of the wait.
    await page.waitForTimeout(6_000);
    await expireEmailThrottle(email);

    const before = Date.now() - 1000;
    await main(page).getByRole("button", { name: "Resend email" }).click();
    await expect(main(page).getByText(NEUTRAL)).toBeVisible();
    const second = await waitForEmail(email, "verification", { after: before });
    expect(linkPath(second)).not.toBe(linkPath(first));

    await page.goto(linkPath(first));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Link not valid");
    await page.goto(linkPath(second));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your email is verified");
  });

  test("an immediate second request must wait; the countdown re-enables the button (US5-2)", async ({
    page,
  }) => {
    const { email } = await signUp(page);
    await waitForEmail(email, "verification");
    const sentBefore = (await listEmails(email, "verification")).length;

    // Leave about 3 seconds of the 60-second wait.
    await setEmailThrottleAge(email, 57);
    const button = main(page).getByRole("button", { name: "Resend email" });
    await button.click();
    await expect(main(page).getByRole("alert")).toContainText(WAIT);
    await expect(button).toBeDisabled();
    await expect(button).toBeEnabled({ timeout: 8_000 });
    await expect(main(page).getByRole("alert")).toHaveCount(0);
    expect(await listEmails(email, "verification")).toHaveLength(sentBefore);
  });

  test("unknown and verified addresses get the same answer and no email (US5-3, FR-035)", async ({
    page,
  }) => {
    const { email: verified } = await signUpAndVerify(page);
    await expireEmailThrottle(verified);
    const unknown = uniqueEmail("nobody");
    const before = Date.now() - 1000;
    // Count, not time window: the sign-up email can land inside the 1-second margin above.
    const verifiedSentBefore = (await listEmails(verified, "verification")).length;

    for (const address of [unknown, verified]) {
      await resendFromInvalidPage(page, address);
      await expect(main(page).getByRole("status")).toHaveText(NEUTRAL);
    }
    await expectNoEmail(unknown, "verification", { after: before });
    expect(await listEmails(verified, "verification")).toHaveLength(verifiedSentBefore);

    // The wait applies to every address alike.
    for (const address of [unknown, verified]) {
      await resendFromInvalidPage(page, address);
      await expect(main(page).getByRole("alert")).toContainText(WAIT);
    }
  });

  test("resend works from the login 'not verified' alert (FR-010)", async ({ page }) => {
    const { email } = await signUp(page);
    await expireEmailThrottle(email);
    await page.goto("/en/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Log in", exact: true }).click();

    const before = Date.now() - 1000;
    await main(page).getByRole("button", { name: "Resend verification email" }).click();
    await expect(main(page).getByText(NEUTRAL)).toBeVisible();
    await waitForEmail(email, "verification", { after: before });
  });

  test("resend works from the expired and invalid verify pages (FR-010)", async ({ page }) => {
    const { email } = await signUp(page);
    const user = await findUser(email);
    const now = Math.floor(Date.now() / 1000);
    const expired = signVerificationToken({ email, userId: user?.id, iat: now - 90_000, exp: now - 3600 });

    await expireEmailThrottle(email);
    let before = Date.now() - 1000;
    await page.goto(`/en/verify-email/${expired}`);
    await page.getByRole("button", { name: "Send a new link" }).click();
    await expect(main(page).getByText(NEUTRAL)).toBeVisible();
    await waitForEmail(email, "verification", { after: before });

    await expireEmailThrottle(email);
    before = Date.now() - 1000;
    await resendFromInvalidPage(page, email);
    await expect(main(page).getByText(NEUTRAL)).toBeVisible();
    const newest = await waitForEmail(email, "verification", { after: before });
    await page.goto(linkPath(newest));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your email is verified");
  });

  test("resend works from the sign-up 'already exists' alert (FR-007)", async ({ page }) => {
    const { email } = await signUp(page);
    await expireEmailThrottle(email);
    await page.goto("/en/signup");
    await fillSignUp(page, { name: "Again", email });
    await page.getByRole("button", { name: "Create account" }).click();

    const before = Date.now() - 1000;
    await main(page).getByRole("alert").getByRole("button", { name: "Resend verification email" }).click();
    await expect(main(page).getByText(NEUTRAL)).toBeVisible();
    await waitForEmail(email, "verification", { after: before });
  });
});
