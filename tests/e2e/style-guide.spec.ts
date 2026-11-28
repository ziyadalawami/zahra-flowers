import { expect, test } from "@playwright/test";
import { COLOR_TOKENS } from "../../src/lib/design-tokens";
import { waitForAuthFormHydration } from "./helpers/users";

// specs/003-design-system US3, FR-021, FR-022, SC-005.

const SECTIONS = {
  en: ["Colors", "Typography", "Spacing and corners", "Buttons", "Form fields", "Alerts", "Cards", "Product card", "Sorting, pages and gallery", "Flower facts panel", "Product colors", "Side panel", "Cart", "Admin dashboard"],
  ar: ["الألوان", "الخطوط", "المسافات والزوايا", "الأزرار", "حقول النماذج", "التنبيهات", "البطاقات", "بطاقة المنتج", "الترتيب والصفحات والمعرض", "لوحة حقائق الزهور", "ألوان المنتجات", "لوحة جانبية", "السلة", "لوحة معلومات الإدارة"],
} as const;

for (const locale of ["en", "ar"] as const) {
  test(`style guide shows every section and color (${locale})`, async ({ page }) => {
    const response = await page.goto(`/${locale}/style-guide`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");

    const main = page.getByRole("main");
    for (const name of SECTIONS[locale]) {
      await expect(main.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    }
    for (const token of COLOR_TOKENS) {
      const swatch = main.locator(`figure[data-token="${token.name}"]`);
      await expect(swatch).toHaveCount(1);
      await expect(swatch).toContainText(token.hex, { ignoreCase: true });
    }
  });
}

test("style guide is kept out of search engines and navigation (FR-022)", async ({ page }) => {
  await page.goto("/en/style-guide");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  // The language switch links to the Arabic style guide; the menus never do.
  await expect(page.locator('nav a[href*="/style-guide"]')).toHaveCount(0);
  await page.goto("/en");
  await expect(page.locator('a[href*="/style-guide"]')).toHaveCount(0);
});

test("style guide shows Arabic samples in Arabic faces on the English page", async ({ page }) => {
  await page.goto("/en/style-guide");
  // Headings use Alexandria, which draws Arabic too (brand round 2026-11-27).
  const arabicSample = page.locator('[lang="ar"] .font-display').first();
  const fontFamily = await arabicSample.evaluate((element) => getComputedStyle(element).fontFamily);
  // next/font gives each face a generated family name that contains the font's name.
  expect(fontFamily).toMatch(/Alexandria/i);
});

test("style guide has no sideways scrolling at 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const locale of ["en", "ar"] as const) {
    await page.goto(`/${locale}/style-guide`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
});

test("the side panel opens from the inline end and closes with Escape (specs/005-shop-discovery T055)", async ({ page }) => {
  for (const [locale, open] of [["en", "Open the side panel"], ["ar", "افتح اللوحة الجانبية"]] as const) {
    await page.goto(`/${locale}/style-guide`);
    await waitForAuthFormHydration(page);
    const trigger = page.getByRole("button", { name: open });
    const dialog = page.getByRole("dialog");
    // The long page (with the dashboard samples, specs/022-admin-dashboard) hydrates in parts, and
    // a click on a part that is not interactive yet is dropped, so click again until it opens.
    await expect(async () => {
      if ((await dialog.count()) === 0) await trigger.click();
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    const width = page.viewportSize()!.width;
    // The panel slides in, so wait for it to settle against the inline end.
    await expect
      .poll(async () => {
        const box = (await dialog.boundingBox())!;
        return locale === "en" ? Math.round(box.x + box.width) : Math.round(box.x);
      })
      .toBe(locale === "en" ? width : 0);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
});
