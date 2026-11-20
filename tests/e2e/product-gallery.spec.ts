import { expect, test, type Locator, type Page } from "@playwright/test";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { expectNoSeriousA11yIssues } from "./helpers/axe";

// specs/010-product-extras US3 (gallery), FR-015 to FR-019, research R4/R5.

const PRODUCT = PRODUCT_SEEDS.find((product) => product.slug === "tulip-carnival")!;
const TOTAL = PRODUCT.images.length;
const PHONE = { width: 390, height: 844 };

function gallery(page: Page): Locator {
  return page.locator('[data-slot="product-gallery"]');
}

function strip(page: Page): Locator {
  return page.locator('[data-slot="product-gallery-strip"]');
}

function thumbnails(page: Page): Locator {
  return page.locator('[data-slot="product-gallery-thumbnail"]');
}

/** Waits until the gallery is interactive: the previous/next buttons render after hydration. */
async function waitForGallery(page: Page): Promise<void> {
  await expect(page.locator('[data-slot="product-gallery-next"]')).toBeVisible();
}

/** The 1-based number of the slide that fills the strip. */
async function visibleSlide(page: Page): Promise<number> {
  return strip(page).evaluate((element) => {
    const box = element.getBoundingClientRect();
    const slides = [...element.querySelectorAll<HTMLElement>("figure")];
    const index = slides.findIndex((slide) => Math.abs(slide.getBoundingClientRect().left - box.left) < 2);
    return index + 1;
  });
}

/**
 * A touch swipe from raw touch events, so the browser's own scrolling and snapping handle it.
 * `direction` is where the finger moves: "left" shows the next photo in English and the previous
 * one in Arabic.
 */
async function swipe(page: Page, direction: "left" | "right" | "up"): Promise<void> {
  const box = (await strip(page).boundingBox())!;
  const session = await page.context().newCDPSession(page);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const dx = direction === "left" ? -box.width * 0.6 : direction === "right" ? box.width * 0.6 : 0;
  const dy = direction === "up" ? -box.height * 0.4 : 0;
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let step = 1; step <= 10; step += 1) {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + (dx * step) / 10, y: y + (dy * step) / 10 }],
    });
  }
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  // Headless Chromium only finishes the scroll snap after the next input; a tap on the photo
  // (not a link) ends the gesture as lifting a finger does on a device.
  await page.waitForTimeout(300);
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await session.detach();
}

test.describe("on a phone", () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test("a swipe shows the next photo and stops at the last one (US3-1, US3-2)", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT.slug}`);
    await waitForGallery(page);
    expect(await visibleSlide(page)).toBe(1);
    await swipe(page, "left");
    await expect.poll(() => visibleSlide(page)).toBe(2);
    await expect(thumbnails(page).nth(1)).toHaveAttribute("aria-current", "true");
    await expect(gallery(page).getByRole("status")).toHaveText(`Photo 2 of ${TOTAL}`);
    // The last photo stays put.
    await swipe(page, "left");
    await page.waitForTimeout(500);
    expect(await visibleSlide(page)).toBe(TOTAL);
  });

  test("in Arabic a swipe to the right shows the next photo (US3-3)", async ({ page }) => {
    await page.goto(`/ar/products/${PRODUCT.slug}`);
    await waitForGallery(page);
    await swipe(page, "right");
    await expect(thumbnails(page).nth(1)).toHaveAttribute("aria-current", "true");
  });

  test("a vertical swipe scrolls the page, not the strip", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT.slug}`);
    await waitForGallery(page);
    const before = await page.evaluate(() => window.scrollY);
    await swipe(page, "up");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
    expect(await visibleSlide(page)).toBe(1);
  });
});

test.describe("on a desktop", () => {
  for (const [locale, key] of [
    ["en", "ArrowRight"],
    ["ar", "ArrowLeft"],
  ] as const) {
    test(`the arrow keys move through the photos (${locale}, US3-4)`, async ({ page }) => {
      await page.goto(`/${locale}/products/${PRODUCT.slug}`);
      await waitForGallery(page);
      await strip(page).focus();
      await page.keyboard.press(key);
      await expect(thumbnails(page).nth(1)).toHaveAttribute("aria-current", "true");
    });
  }

  test("previous and next are disabled at the ends and announce the photo (FR-017)", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT.slug}`);
    await waitForGallery(page);
    const previous = gallery(page).getByRole("button", { name: "Previous photo" });
    const next = gallery(page).getByRole("button", { name: "Next photo" });
    await expect(previous).toBeDisabled();
    await next.click();
    await expect(gallery(page).getByRole("status")).toHaveText(`Photo 2 of ${TOTAL}`);
    await expect(thumbnails(page).nth(1)).toHaveAttribute("aria-current", "true");
    await expect(next).toBeDisabled();
    await previous.click();
    await expect(thumbnails(page).first()).toHaveAttribute("aria-current", "true");
  });

  test("a thumbnail moves the strip without moving the page", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT.slug}`);
    await waitForGallery(page);
    // Playwright scrolls the thumbnail into view before clicking; measure after that.
    await thumbnails(page).nth(1).scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);
    await thumbnails(page).nth(1).click();
    await expect.poll(() => visibleSlide(page)).toBe(2);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await expect(page).not.toHaveURL(/#photo-2$/);
  });

  test("only the first photo loads eagerly (FR-019)", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT.slug}`);
    const photos = strip(page).locator('[data-slot="product-gallery-photo"]');
    await expect(photos).toHaveCount(TOTAL);
    await expect(photos.first()).toHaveAttribute("fetchpriority", "high");
    for (let index = 1; index < TOTAL; index += 1) {
      await expect(photos.nth(index)).toHaveAttribute("loading", "lazy");
      await expect(photos.nth(index)).not.toHaveAttribute("fetchpriority", "high");
    }
  });

  for (const locale of ["en", "ar"] as const) {
    test(`has no serious accessibility issues (${locale})`, async ({ page }) => {
      await page.goto(`/${locale}/products/${PRODUCT.slug}`);
      await waitForGallery(page);
      await expectNoSeriousA11yIssues(page);
    });
  }
});

test("without JavaScript every photo is there and the thumbnails reach them (US3-6, FR-018)", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`/en/products/${PRODUCT.slug}`);
  await expect(strip(page).locator("img")).toHaveCount(TOTAL);
  expect(await visibleSlide(page)).toBe(1);
  await expect(page.locator('[data-slot="product-gallery-next"]')).toHaveCount(0);
  await thumbnails(page).nth(1).click();
  await expect(page).toHaveURL(/#photo-2$/);
  await expect.poll(() => visibleSlide(page)).toBe(2);
  await context.close();
});
