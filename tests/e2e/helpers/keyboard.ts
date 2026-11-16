import type { Locator, Page } from "@playwright/test";

/**
 * Presses Tab until `target` has focus, as a keyboard-only user would (fails after `limit`).
 * Product cards have two tab stops each (the link and "Add to cart", specs/006-shopping-cart
 * R11), so a page full of cards needs many presses before the order wraps back to the header.
 */
export async function tabTo(page: Page, target: Locator, limit = 80): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Could not reach the element with Tab");
}
