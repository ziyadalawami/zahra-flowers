import type { Locator, Page } from "@playwright/test";

/** Presses Tab until `target` has focus, as a keyboard-only user would (fails after `limit`). */
export async function tabTo(page: Page, target: Locator, limit = 40): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error("Could not reach the element with Tab");
}
