import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { GOOGLE_BUTTON } from "./helpers/google";
import { expect, test, waitForAuthFormHydration } from "./helpers/users";

// specs/021-google-login US3 (FR-002–FR-005, SC-004): the Google button and the "or" divider fit
// the auth card in both languages, from phone to desktop widths, and are keyboard accessible.

test.describe.configure({ timeout: 120_000 });

const PAGES = ["login", "signup"] as const;
const LOCALES = ["en", "ar"] as const;
const WIDTHS = [320, 768, 1280] as const;
const EMAIL_LABEL = { en: "Email", ar: "البريد الإلكتروني" } as const;

for (const locale of LOCALES) {
  for (const from of PAGES) {
    test(`/${locale}/${from}: button, divider and email field line up at every width`, async ({ page }) => {
      await page.goto(`/${locale}/${from}`);
      await waitForAuthFormHydration(page);
      const button = page.getByRole("button", { name: GOOGLE_BUTTON[locale][from] });
      const divider = page.locator('[data-slot="auth-divider"]');
      const email = page.getByLabel(EMAIL_LABEL[locale], { exact: true });

      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `no sideways scroll at ${width}px`).toBeLessThanOrEqual(0);

        const [buttonBox, dividerBox, emailBox] = await Promise.all([
          button.boundingBox(),
          divider.boundingBox(),
          email.boundingBox(),
        ]);
        if (!buttonBox || !dividerBox || !emailBox) throw new Error("missing box");
        expect(Math.abs(buttonBox.width - emailBox.width), `same width at ${width}px`).toBeLessThanOrEqual(1);
        expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(dividerBox.y);
        expect(dividerBox.y + dividerBox.height).toBeLessThanOrEqual(emailBox.y);

        // The mark leads the label: on the left in English, on the right in Arabic.
        const markBox = await button.locator("img").boundingBox();
        const labelBox = await button.locator("span").last().boundingBox();
        if (!markBox || !labelBox) throw new Error("missing mark or label");
        if (locale === "ar") expect(markBox.x).toBeGreaterThanOrEqual(labelBox.x + labelBox.width - 1);
        else expect(markBox.x + markBox.width).toBeLessThanOrEqual(labelBox.x + 1);
      }

      await expectNoSeriousA11yIssues(page);
    });
  }
}

test("the Google button is reached with Tab, shows focus, and Enter starts Google login", async ({ page }) => {
  await page.goto("/en/login");
  await waitForAuthFormHydration(page);
  const button = page.getByRole("button", { name: GOOGLE_BUTTON.en.login });
  for (let presses = 0; presses < 40; presses += 1) {
    await page.keyboard.press("Tab");
    if (await button.evaluate((element) => element === document.activeElement)) break;
  }
  await expect(button).toBeFocused();
  const outline = await button.evaluate((element) => getComputedStyle(element).outlineStyle);
  expect(outline).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/test-google\/authorize/);
});
