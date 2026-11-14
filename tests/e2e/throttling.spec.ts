import type { Browser, Page } from "@playwright/test";
import { PASSWORD, expect, randomIp, signUpAndVerify, test, uniqueEmail } from "./helpers/users";

const TOO_MANY = "Too many attempts. Try again in 15 minutes.";
const INCORRECT = "The email or password is incorrect.";

/** A page whose requests all come from one made-up client IP (research R6 "E2E tests"). */
async function pageFromIp(browser: Browser, ip = randomIp()): Promise<Page> {
  const context = await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": ip } });
  return context.newPage();
}

/** Submits the login form and returns the alert text (empty when the login succeeded). */
async function attempt(page: Page, email: string, password: string): Promise<string> {
  await page.goto("/en/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert.or(page.getByRole("button", { name: /^Account menu for / }))).toBeVisible();
  return (await alert.count()) > 0 ? alert.innerText() : "";
}

test.describe("login throttling (US2, FR-015)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("5 failures from one device block that device, even with the right password", async ({
    page,
    browser,
  }) => {
    const { email } = await signUpAndVerify(page);
    const device = await pageFromIp(browser);

    for (let i = 0; i < 5; i += 1) {
      expect(await attempt(device, email, "wrong-password-1")).toContain(INCORRECT);
    }
    const blocked = await attempt(device, email, PASSWORD);
    expect(blocked).toContain(TOO_MANY);

    const alert = device.getByRole("main").getByRole("alert");
    await alert.getByRole("link", { name: "Forgot your password?" }).click();
    await expect(device).toHaveURL(/\/en\/forgot-password$/);

    const otherDevice = await pageFromIp(browser);
    expect(await attempt(otherDevice, email, PASSWORD)).toBe("");
    await expect(otherDevice).toHaveURL(/\/en$/);
  });

  test("20 failures for one email across devices block that email everywhere", async ({
    page,
    browser,
  }) => {
    const { email } = await signUpAndVerify(page);

    for (let device = 0; device < 5; device += 1) {
      const devicePage = await pageFromIp(browser);
      for (let i = 0; i < 4; i += 1) {
        expect(await attempt(devicePage, email, "wrong-password-1")).toContain(INCORRECT);
      }
      await devicePage.context().close();
    }

    const fresh = await pageFromIp(browser);
    expect(await attempt(fresh, email, PASSWORD)).toContain(TOO_MANY);
  });

  test("the refusal for an unknown email looks the same as for a known one (FR-035)", async ({
    page,
    browser,
  }) => {
    const { email } = await signUpAndVerify(page);
    const known = await pageFromIp(browser);
    const unknown = await pageFromIp(browser);
    const unknownEmail = uniqueEmail("nobody");

    for (let i = 0; i < 5; i += 1) {
      await attempt(known, email, "wrong-password-1");
      await attempt(unknown, unknownEmail, "wrong-password-1");
    }
    const knownText = await attempt(known, email, "wrong-password-1");
    const unknownText = await attempt(unknown, unknownEmail, "wrong-password-1");
    expect(knownText).toContain(TOO_MANY);
    expect(unknownText).toBe(knownText);
  });
});
