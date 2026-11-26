import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/**
 * Runs axe on the current page and fails on serious or critical violations
 * (specs/005-shop-discovery SC-006, research R17). Minor and moderate findings are reported
 * by name in the failure message only when a serious one is present.
 */
export async function expectNoSeriousA11yIssues(page: Page): Promise<void> {
  await settleEntrances(page);
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical",
  );
  const summary = serious.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.nodes
        .map((node) => node.target.join(" "))
        .join(", ")}`,
  );
  expect(summary, "serious or critical accessibility issues").toEqual([]);
}

/**
 * Waits for the one-time entrances to finish (the page openings rise and fade in for about a
 * second, redesign 2026-11-25), so the contrast check measures the text as it settles rather than
 * half faded. Looping animations (spinners, the pending-link bar) never finish and are skipped,
 * and so are scroll-driven ones (the home note envelope, the category tabs' fade): they follow the
 * scroll position, not time, so they finish only when the page is scrolled.
 */
async function settleEntrances(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.timeline instanceof DocumentTimeline)
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
}
