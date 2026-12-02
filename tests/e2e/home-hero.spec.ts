import { expect, test } from "@playwright/test";

// specs/003-design-system US1, FR-011–FR-017 as amended by the brand round 2026-11-27 and the hero
// redesign 2026-12-02: the home hero is one photo with the twin word across its top;
// nothing changes slides.

const TEXT = {
  en: {
    heading: "Bouquets tied by hand, delivered on your day",
    shop: "Shop bouquets",
    twin: "زهرة",
    twinLang: "ar",
  },
  ar: {
    heading: "باقات نربطها بأيدينا، وتصل في يومك",
    shop: "تسوّق الباقات",
    twin: "Zahra",
    twinLang: "en",
  },
} as const;

test.describe("home hero (US1)", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`one photo, the heading, the shop link and the twin word (${locale})`, async ({ page }) => {
      await page.goto(`/${locale}`);
      const hero = page.locator('[data-slot="home-hero"]');
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(TEXT[locale].heading);
      await expect(hero.getByRole("link", { name: TEXT[locale].shop })).toHaveAttribute(
        "href",
        `/${locale}/shop`,
      );
      await expect(hero.getByRole("img")).toHaveCount(1);
      await expect(hero.getByRole("img")).toBeInViewport();

      // The twin word is the store's name in the other script, decorative and hidden from
      // assistive tech, across the top half of the photo.
      const twin = hero.locator(`[data-twin="${TEXT[locale].twin}"]`);
      await expect(twin).toHaveAttribute("aria-hidden", "true");
      await expect(twin).toHaveAttribute("lang", TEXT[locale].twinLang);
      const [heroBox, twinBox] = await Promise.all([hero.boundingBox(), twin.boundingBox()]);
      expect(twinBox!.y + twinBox!.height / 2).toBeLessThan(heroBox!.y + heroBox!.height / 2);
    });
  }

  test("nothing changes slides: no carousel, buttons or dots", async ({ page }) => {
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/en");
      const hero = page.locator('[data-slot="home-hero"]');
      await expect(hero.getByRole("button")).toHaveCount(0);
      await expect(page.locator('[aria-roledescription="carousel"]')).toHaveCount(0);
      // Only the shop link can take focus in the hero.
      await expect(hero.getByRole("link")).toHaveCount(1);
    }
  });

  test("works before JavaScript: photo, heading, and shop link", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TEXT.en.heading);
    await expect(page.getByRole("main").getByRole("link", { name: TEXT.en.shop })).toBeVisible();
    await expect(page.getByRole("img", { name: /dim florist studio/ })).toBeInViewport();
    await context.close();
  });

  test("Arabic: the words sit on the reading-start side", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/ar");
    const hero = page.locator('[data-slot="home-hero"]');
    const [heroBox, headingBox] = await Promise.all([
      hero.boundingBox(),
      page.getByRole("heading", { level: 1 }).boundingBox(),
    ]);
    expect(headingBox!.x + headingBox!.width).toBeGreaterThan(heroBox!.x + heroBox!.width * 0.75);
  });

  test("no sideways scrolling at 360 px in either language", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const locale of ["en", "ar"] as const) {
      await page.goto(`/${locale}`);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
