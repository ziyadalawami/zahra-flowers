import type { Page } from "@playwright/test";
import { tabTo } from "./helpers/keyboard";
import { linkPath, waitForEmail } from "./helpers/outbox";
import { PASSWORD, expect, logIn, signUp, signUpAndVerify, test, uniqueEmail } from "./helpers/users";

const LOCALES = [
  { locale: "en", dir: "ltr" },
  { locale: "ar", dir: "rtl" },
] as const;
const WIDTHS = [320, 768, 1280];
const ENGLISH_UI_WORDS = ["Log in", "Password", "Email", "Create account"];

/** Requests a reset link for `email` and returns its token. */
async function resetToken(page: Page, email: string): Promise<string> {
  const before = Date.now() - 1000;
  await page.goto("/en/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toBeVisible();
  const path = linkPath(await waitForEmail(email, "passwordReset", { after: before }));
  return path.split("/").pop() ?? "";
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test.describe("auth pages in both languages (SC-005, SC-008)", () => {
  test("every auth page has the right lang/dir and never scrolls sideways", async ({ page }) => {
    test.setTimeout(120_000);
    const { email } = await signUpAndVerify(page);
    const token = await resetToken(page, email);
    const paths = ["/signup", "/login", "/forgot-password", `/reset-password/${token}`, "/verify-email/not-a-token"];

    for (const { locale, dir } of LOCALES) {
      for (const path of paths) {
        await page.goto(`/${locale}${path}`);
        const html = page.locator("html");
        await expect(html).toHaveAttribute("lang", locale);
        await expect(html).toHaveAttribute("dir", dir);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 800 });
          expect(await horizontalOverflow(page), `${locale}${path} at ${width}px`).toBeLessThanOrEqual(0);
        }
      }
    }
  });

  test("Arabic auth pages contain no English UI words (SC-005)", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    const token = await resetToken(page, email);
    for (const path of ["/signup", "/login", "/forgot-password", `/reset-password/${token}`, "/verify-email/x"]) {
      await page.goto(`/ar${path}`);
      const text = await page.locator("body").innerText();
      for (const word of ENGLISH_UI_WORDS) {
        expect(text, `/ar${path} contains "${word}"`).not.toContain(word);
      }
    }
  });

  test("sign-up can be completed with only the keyboard", async ({ page }) => {
    const email = uniqueEmail();
    await page.goto("/en/signup");
    await tabTo(page, page.getByLabel("Name"));
    await page.keyboard.type("Keyboard User");
    await page.keyboard.press("Tab");
    await page.keyboard.type(email);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main").getByRole("status")).toContainText(email);
  });

  test("forgot-password and reset-password can be completed with only the keyboard", async ({
    page,
  }) => {
    const { email } = await signUpAndVerify(page);
    const before = Date.now() - 1000;

    await page.goto("/en/forgot-password");
    await tabTo(page, page.getByLabel("Email"));
    await page.keyboard.type(email);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main").getByRole("status")).toContainText(email);

    await page.goto(linkPath(await waitForEmail(email, "passwordReset", { after: before })));
    const newPassword = page.getByLabel("New password", { exact: true });
    await tabTo(page, newPassword);
    await page.keyboard.type("keyboard-pass-1");
    await tabTo(page, page.getByLabel("Confirm new password"), 5);
    await page.keyboard.type("keyboard-pass-1");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Password changed");
    await logIn(page, { email, password: "keyboard-pass-1" });
  });

  test("switching language on a reset link keeps the token and the form works", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    const token = await resetToken(page, email);

    await page.goto(`/en/reset-password/${token}`);
    await page.getByRole("banner").getByRole("link", { name: "Switch to Arabic" }).click();
    await expect(page).toHaveURL(`/ar/reset-password/${token}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("اختر كلمة مرور جديدة");

    const before = Date.now() - 1000;
    await page.getByLabel("كلمة المرور الجديدة", { exact: true }).fill("arabic-pass-1");
    await page.getByLabel("تأكيد كلمة المرور الجديدة").fill("arabic-pass-1");
    await page.getByRole("button", { name: "تغيير كلمة المرور" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("تم تغيير كلمة المرور");

    // The "password changed" email follows the page the reset was completed on (US4-7).
    const changed = await waitForEmail(email, "passwordChanged", { after: before });
    expect(changed.locale).toBe("ar");
    expect(linkPath(changed)).toBe("/ar/forgot-password");
  });

  for (const name of ["ليلى أحمد", "Layla أحمد"]) {
    test(`the name "${name}" shows in the email and the account menu`, async ({ page }) => {
      const before = Date.now() - 1000;
      const { email } = await signUp(page, { locale: "ar", name });
      const message = await waitForEmail(email, "verification", { after: before });
      expect(message.text).toContain(name);
      await page.goto(linkPath(message));

      await logIn(page, { email });
      await page.goto("/ar");
      const button = page.getByRole("banner").getByRole("button", { name: `قائمة حساب ${name}` });
      await expect(button).toContainText(name);
      await button.click();
      await expect(page.getByRole("menu")).toContainText(name);
    });
  }
});
