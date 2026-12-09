import { expect, test } from "@playwright/test";
import { OCCASION_SEEDS } from "../../prisma/seed-data/occasions";

// Every photo that zooms on hover carries the Firefox fixes (fix 2026-12-09; the `photo-steady`
// and `photo-zoom` utilities in globals.css). In Firefox (Zen) the page moved up and down under a
// zooming photo at some widths (scroll anchoring), and the slow zoom shook (pixel snapping).
// Playwright's Firefox doesn't show either, so a motion test there would pass with or without the
// fixes; instead this checks the fixes are on every such photo, which any browser can do.

const FIRST_OCCASION = [...OCCASION_SEEDS].sort((a, b) => a.position - b.position)[0].slug;

const PLACES = [
  { name: "occasion tiles", path: "/en/occasions", photo: '[data-slot="occasion-tile"] img' },
  { name: "home gallery", path: "/en", photo: '[aria-labelledby="home-gallery-title"] li img' },
  { name: "About photos", path: "/en/about", photo: '[data-slot="about-journey"] li img' },
  {
    name: "product cards",
    path: `/en/occasions/${FIRST_OCCASION}`,
    photo: '[data-slot="product-card-main-photo"], [data-slot="product-card-hover-photo"]',
  },
];

for (const place of PLACES) {
  test(`${place.name}: every hover-zoom photo carries the Firefox fixes`, async ({ page }) => {
    await page.goto(place.path);
    const photos = page.locator(place.photo);
    await expect(photos.first()).toBeVisible();
    const styles = await photos.evaluateAll((images) =>
      images.map((image) => {
        const style = getComputedStyle(image);
        return { overflowAnchor: style.overflowAnchor, rotate: style.rotate };
      }),
    );
    expect(styles.length).toBeGreaterThan(1);
    for (const style of styles) expect(style).toEqual({ overflowAnchor: "none", rotate: "0.02deg" });
  });
}

test("occasion tiles: the photo zooms on hover and settles back", async ({ browser }) => {
  // The motion itself is under test, so it runs (the config turns it off for other specs).
  const context = await browser.newContext({ reducedMotion: "no-preference" });
  const page = await context.newPage();
  await page.goto("/en/occasions");
  const tile = page.locator('[data-slot="occasion-tile"]').first();
  const photo = tile.locator("img");
  await tile.hover();
  await expect(photo).toHaveCSS("scale", "1.03");
  await page.mouse.move(1, 1);
  await expect(photo).toHaveCSS("scale", "none");
  await context.close();
});
