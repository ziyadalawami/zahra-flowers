import { expect, test, type Page } from "@playwright/test";

const MENU_BUTTON = 'button[aria-controls="mobile-menu-panel"]';
const PANEL = "#mobile-menu-panel";
const PAGES = ["", "/shop", "/about", "/contact", "/cart", "/login"];
const WIDTHS = [320, 768, 1280];
const LOCALES = ["en", "ar"];

async function setWidth(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
}

test.describe("mobile menu (US4)", () => {
  test("opens, closes with Escape, and closes after navigating", async ({ page }) => {
    await setWidth(page, 375);
    await page.goto("/en");
    const banner = page.getByRole("banner");
    const button = page.locator(MENU_BUTTON);

    await expect(button).toBeVisible();
    await expect(button).toHaveAccessibleName("Open menu");
    await expect(banner.getByRole("link", { name: "Shop" })).toBeHidden();

    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(button).toHaveAccessibleName("Close menu");
    const panel = page.locator(PANEL);
    await expect(panel.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "Shop" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "Switch to Arabic" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();
    await expect(panel).toBeHidden();

    await button.click();
    await panel.getByRole("link", { name: "Shop" }).click();
    await expect(page).toHaveURL(/\/en\/shop$/);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
  });

  test("shows inline navigation on desktop", async ({ page }) => {
    await setWidth(page, 1280);
    await page.goto("/en");
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await expect(page.locator(MENU_BUTTON)).toBeHidden();
  });

  test("closes when the window grows to desktop width", async ({ page }) => {
    await setWidth(page, 900);
    await page.goto("/en");
    const button = page.locator(MENU_BUTTON);
    await button.click();
    await expect(page.locator(PANEL)).toBeVisible();

    await setWidth(page, 1280);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(PANEL)).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  });

  for (const [locale, edge] of [["en", "right"], ["ar", "left"]] as const) {
    test(`opens from the ${edge} edge in ${locale}`, async ({ page }) => {
      await setWidth(page, 375);
      await page.goto(`/${locale}`);
      await page.locator(MENU_BUTTON).click();
      const box = await page.locator(PANEL).boundingBox();
      expect(box).not.toBeNull();
      if (!box) return;
      if (edge === "right") {
        expect(Math.round(box.x + box.width)).toBe(375);
      } else {
        expect(Math.round(box.x)).toBe(0);
      }
    });
  }
});

test.describe("no horizontal scrolling (SC-006)", () => {
  for (const width of WIDTHS) {
    for (const locale of LOCALES) {
      test(`${locale} at ${width}px`, async ({ page }) => {
        await setWidth(page, width);
        for (const path of PAGES) {
          await page.goto(`/${locale}${path}`);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(overflow, `/${locale}${path}`).toBeLessThanOrEqual(0);
        }
      });
    }
  }
});
