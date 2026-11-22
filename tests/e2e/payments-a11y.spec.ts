import type { Browser, Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { waitForHydration } from "./helpers/checkout";
import { chooseCard, customerOnReview, payOnFakeGateway, placeCardOrder } from "./helpers/payments";
import { expect, randomIp, test } from "./helpers/users";

// specs/015-card-payments T057: no serious accessibility issues on the new payment screens.

test.describe.configure({ timeout: 150_000 });

async function adminPage(browser: Browser, page: Page): Promise<Page> {
  const context = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const admin = await context.newPage();
  await signUpAdminAndLogIn(admin);
  return admin;
}

for (const locale of ["en", "ar"] as const) {
  test(`payment screens are accessible (${locale})`, async ({ page, browser }) => {
    await customerOnReview(page, { locale });
    await waitForHydration(page);
    await chooseCard(page);
    await expectNoSeriousA11yIssues(page);

    const { orderNumber } = await placeCardOrder(page, locale);
    await expectNoSeriousA11yIssues(page);

    // An unpaid order: the payment section with "Try paying again" and "Pay cash instead".
    await page.goto(`/${locale}/orders/${orderNumber}`);
    await expect(page.locator('[data-slot="payment-actions"]')).toBeVisible();
    await expectNoSeriousA11yIssues(page);

    await page.locator('[data-slot="retry-payment-form"] button').click();
    await expect(page).toHaveURL(/\/payments\/test-gateway\//);
    await payOnFakeGateway(page, "pay");
    await expect(page.locator('[data-slot="order-payment"] [data-slot="payment-status"]')).toBeVisible();
    await expectNoSeriousA11yIssues(page);

    const admin = await adminPage(browser, page);
    await admin.goto(`/${locale}/admin/orders/${orderNumber}`);
    await expect(admin.locator('[data-slot="admin-order-payment-panel"]')).toBeVisible();
    await expectNoSeriousA11yIssues(admin);
    await admin.goto(`/${locale}/admin/orders?payment=paid`);
    await expectNoSeriousA11yIssues(admin);
    await admin.context().close();
  });
}
