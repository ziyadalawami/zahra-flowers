import { addFromProductPage } from "./helpers/cart";
import { expect, test } from "./helpers/users";

// specs/006-shopping-cart US3: the header's item count (FR-021–FR-023, research R7).

const LINK = '[data-slot="header-cart"]';
const BADGE = '[data-slot="cart-count"]';

test.describe("header cart count (US3)", () => {
  test("no badge on a fresh visit, and the link keeps its size when the count arrives", async ({ page }) => {
    await page.goto("/en");
    const link = page.locator(LINK);
    await expect(link).toHaveAccessibleName("Cart");
    await expect(page.locator(BADGE)).toHaveCount(0);
    const before = await link.boundingBox();

    await addFromProductPage(page, "sunset-tulips", 2);
    await expect(page.locator(BADGE)).toHaveText("2");
    const after = await link.boundingBox();
    expect(after?.width).toBe(before?.width);
    expect(after?.height).toBe(before?.height);
  });

  test("shows the total quantity, across reloads and languages, and goes away when empty", async ({ page }) => {
    await addFromProductPage(page, "sunset-tulips", 2);
    await addFromProductPage(page, "blush-rose-posy", 2);
    await expect(page.locator(BADGE)).toHaveText("4");
    await expect(page.locator(LINK)).toHaveAccessibleName("Cart, 4 items");

    await page.reload();
    await expect(page.locator(BADGE)).toHaveText("4");

    await page.getByRole("banner").getByRole("link", { name: "Switch to Arabic" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    // Western digits, like every number on the site; the Arabic plural form for 3–10.
    await expect(page.locator(BADGE)).toHaveText("4");
    await expect(page.locator(LINK)).toHaveAccessibleName(/^السلة، [4٤] منتجات$/);

    await page.goto("/en/cart");
    await page.locator('[data-slot="cart-toasts"]').waitFor({ state: "attached" });
    for (const name of ["Sunset Tulips", "Blush Rose Posy"]) {
      await page.getByRole("button", { name: `Remove ${name}` }).click();
      await expect(page.getByRole("button", { name: `Remove ${name}` })).toHaveCount(0);
    }
    await expect(page.locator(BADGE)).toHaveCount(0);
    await expect(page.locator(LINK)).toHaveAccessibleName("Cart");
  });

  test("shows 99+ above 99 while the cart page shows the real count", async ({ page }) => {
    test.setTimeout(120_000);
    const slugs = [
      "tulip-carnival",
      "coral-garden-rose",
      "keepsake-flower-box",
      "vintage-rose-garden",
      "zebra-haworthia-pot",
      "blush-rose-posy",
      "flame-tulip",
      "ranunculus-harvest-basket",
      "evergreen-desk-plant",
      "sunset-tulips",
    ];
    for (const slug of slugs) {
      await addFromProductPage(page, slug, 10);
    }
    await expect(page.locator(BADGE)).toHaveText("99+");
    await expect(page.locator(LINK)).toHaveAccessibleName("Cart, 100 items");
    await page.goto("/en/cart");
    await expect(page.locator('[data-slot="cart-summary"]')).toContainText("100 items");
  });

  test("another tab's change shows when this tab becomes visible again", async ({ page, context }) => {
    await page.goto("/en");
    await page.locator('[data-slot="cart-toasts"]').waitFor({ state: "attached" });
    await expect(page.locator(BADGE)).toHaveCount(0);

    const other = await context.newPage();
    await addFromProductPage(other, "sunset-tulips", 3);
    await other.close();

    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.locator(BADGE)).toHaveText("3");
  });
});
