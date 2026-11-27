import { expect, test, type Page } from "@playwright/test";

// specs/003-design-system US1, FR-011–FR-017, contracts/ui-design-system.md "Home hero".

const TEXT = {
  en: {
    heading: "Bouquets tied by hand, delivered on your day",
    shop: "Shop bouquets",
    region: "Flower garden photos",
    previous: "Previous photo",
    next: "Next photo",
    dot: (n: number) => `Show photo ${n}`,
    position: (n: number) => `${n} of 3`,
  },
  ar: {
    heading: "باقات نربطها بأيدينا، وتصل في يومك",
    shop: "تسوّق الباقات",
    region: "صور حديقة الزهور",
    previous: "الصورة السابقة",
    next: "الصورة التالية",
    dot: (n: number) => `عرض الصورة ${n}`,
    position: (n: number) => `${n} من 3`,
  },
} as const;

type Locale = keyof typeof TEXT;

function dot(page: Page, locale: Locale, n: number) {
  return page.getByRole("button", { name: TEXT[locale].dot(n), exact: true });
}

async function expectCurrent(page: Page, locale: Locale, n: number) {
  await expect(dot(page, locale, n)).toHaveAttribute("aria-current", "true");
}

/** Waits until the slider is interactive (`data-ready` is set once the carousel has started). */
async function openHome(page: Page, locale: Locale) {
  await page.goto(`/${locale}`);
  await expect(page.locator("section[data-ready=true]")).toHaveCount(1);
}

/**
 * Drags across the hero at desktop width; `direction` -1 drags left, 1 drags right. The drag
 * covers 70% of the width: Embla picks the next slide from release speed, or from distance
 * once past halfway, so a long drag is deterministic while a slow short one snaps back.
 */
async function dragHero(page: Page, locale: Locale, direction: -1 | 1) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openHome(page, locale);
  const box = await page.getByRole("region", { name: TEXT[locale].region }).boundingBox();
  if (!box) throw new Error("hero not found");
  const y = box.y + box.height * 0.35;
  const x = box.x + box.width / 2;
  const deltaX = direction * box.width * 0.7;
  await page.mouse.move(x - deltaX / 2, y);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 8 });
  await page.mouse.move(x + deltaX / 2, y, { steps: 8 });
  await page.mouse.up();
}

test.describe("home hero (US1)", () => {
  test("shows the heading, the shop link, and three labelled slides", async ({ page }) => {
    await openHome(page, "en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TEXT.en.heading);
    await expect(page.getByRole("main").getByRole("link", { name: TEXT.en.shop })).toHaveAttribute(
      "href",
      "/en/shop",
    );
    const region = page.getByRole("region", { name: TEXT.en.region });
    await expect(region).toHaveAttribute("aria-roledescription", "carousel");
    // Slides that are not showing are inert, so count them in the DOM, not by role.
    for (let n = 1; n <= 3; n++) {
      await expect(
        region.locator(`[aria-roledescription="slide"][aria-label="${TEXT.en.position(n)}"]`),
      ).toHaveCount(1);
    }
    await expect(region.locator('[aria-roledescription="slide"]:not([inert])')).toHaveCount(1);
    await expect(region.getByRole("img").first()).toHaveAttribute("alt", /bouquet/);
    await expectCurrent(page, "en", 1);
  });

  test("works before JavaScript: first photo, heading, and shop link", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TEXT.en.heading);
    await expect(page.getByRole("main").getByRole("link", { name: TEXT.en.shop })).toBeVisible();
    const firstPhoto = page.getByRole("img", { name: /sunlit flower studio/ });
    await expect(firstPhoto).toBeInViewport();
    await context.close();
  });

  test("arrows and dots change slides and wrap at both ends", async ({ page }) => {
    await openHome(page, "en");
    await page.getByRole("button", { name: TEXT.en.next }).click();
    await expectCurrent(page, "en", 2);
    await page.getByRole("button", { name: TEXT.en.previous }).click();
    await expectCurrent(page, "en", 1);
    await page.getByRole("button", { name: TEXT.en.previous }).click();
    await expectCurrent(page, "en", 3);
    await page.getByRole("button", { name: TEXT.en.next }).click();
    await expectCurrent(page, "en", 1);
    await dot(page, "en", 3).click();
    await expectCurrent(page, "en", 3);
    await expect(dot(page, "en", 1)).not.toHaveAttribute("aria-current", "true");
  });

  test("each slide carries its own text and button; only the current one can be used", async ({
    page,
  }) => {
    await openHome(page, "en");
    const main = page.getByRole("main");
    await dot(page, "en", 3).click();
    await expectCurrent(page, "en", 3);
    await expect(
      main.getByRole("heading", { level: 2, name: "A bouquet for every reason", exact: true }),
    ).toBeVisible();
    await expect(main.getByRole("link", { name: "Shop by occasion", exact: true })).toHaveAttribute(
      "href",
      "/en/occasions",
    );
    // The first slide's button is still in the page, but its slide is inert: it can't be
    // focused or clicked.
    const slides = page.locator('[aria-roledescription="slide"]');
    await expect(slides.nth(0)).toHaveAttribute("inert", "");
    await expect(slides.nth(2)).not.toHaveAttribute("inert", "");
  });

  test("phones have no arrows, only dots and swipe", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openHome(page, "en");
    await expect(page.getByRole("button", { name: TEXT.en.next })).toHaveCount(0);
    await expect(page.getByRole("button", { name: TEXT.en.previous })).toHaveCount(0);
    await dot(page, "en", 2).click();
    await expectCurrent(page, "en", 2);
  });

  for (const [locale, forwardKey, backKey] of [
    ["en", "ArrowRight", "ArrowLeft"],
    ["ar", "ArrowLeft", "ArrowRight"],
  ] as const) {
    test(`arrow keys follow the reading direction (${locale})`, async ({ page }) => {
      await openHome(page, locale);
      await dot(page, locale, 1).focus();
      await page.keyboard.press(forwardKey);
      await expectCurrent(page, locale, 2);
      await page.keyboard.press(backKey);
      await expectCurrent(page, locale, 1);
    });
  }

  test("the next arrow sits on the reading-end side in both languages", async ({ page }) => {
    for (const locale of ["en", "ar"] as const) {
      await openHome(page, locale);
      const previous = await page.getByRole("button", { name: TEXT[locale].previous }).boundingBox();
      const next = await page.getByRole("button", { name: TEXT[locale].next }).boundingBox();
      expect(previous && next).toBeTruthy();
      if (!previous || !next) return;
      if (locale === "en") expect(next.x).toBeGreaterThan(previous.x);
      else expect(next.x).toBeLessThan(previous.x);
    }
  });

  test("dragging toward the reading start moves forward (en)", async ({ page }) => {
    await dragHero(page, "en", -1);
    await expectCurrent(page, "en", 2);
  });

  test("dragging toward the reading start moves forward (ar)", async ({ page }) => {
    await dragHero(page, "ar", 1);
    await expectCurrent(page, "ar", 2);
  });

  test("a short drag snaps back to the same slide", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openHome(page, "en");
    const box = await page.getByRole("region", { name: TEXT.en.region }).boundingBox();
    if (!box) throw new Error("hero not found");
    const y = box.y + box.height * 0.35;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 20, y, { steps: 4 });
    await page.mouse.up();
    await expectCurrent(page, "en", 1);
  });

  // Design polish 2026-11-18: no play/pause button; choosing a slide stops the slideshow.
  test("plays on its own, and choosing a slide stops it for good", async ({ page }) => {
    await openHome(page, "en");
    await expect(page.getByRole("button", { name: /pause|play/i })).toHaveCount(0);
    await expect(dot(page, "en", 2)).toHaveAttribute("aria-current", "true", { timeout: 10_000 });

    await dot(page, "en", 3).click();
    await expectCurrent(page, "en", 3);
    // Move the pointer away so hovering is not what holds it still.
    await page.mouse.move(0, 0);
    await page.waitForTimeout(8_000);
    await expectCurrent(page, "en", 3);
  });

  test("keeps playing while the pointer rests on it", async ({ page }) => {
    await openHome(page, "en");
    const box = await page.locator('[data-slot="hero-slider"]').boundingBox();
    if (!box) throw new Error("hero not found");
    await page.mouse.move(box.x + 12, box.y + box.height - 12);
    await expect(dot(page, "en", 2)).toHaveAttribute("aria-current", "true", { timeout: 10_000 });
  });

  test("with reduced motion it does not advance by itself", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, reducedMotion: "reduce" });
    const page = await context.newPage();
    await openHome(page, "en");
    await page.waitForTimeout(8_000);
    await expectCurrent(page, "en", 1);
    await context.close();
  });

  test("Arabic: slides and controls are translated and right-to-left", async ({ page }) => {
    await openHome(page, "ar");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TEXT.ar.heading);
    const region = page.getByRole("region", { name: TEXT.ar.region });
    await expect(region.getByRole("group", { name: TEXT.ar.position(1) })).toHaveCount(1);
    await page.getByRole("button", { name: TEXT.ar.next }).click();
    await expectCurrent(page, "ar", 2);
  });

  test("no sideways scrolling at 360 px in either language", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const locale of ["en", "ar"] as const) {
      await openHome(page, locale);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
