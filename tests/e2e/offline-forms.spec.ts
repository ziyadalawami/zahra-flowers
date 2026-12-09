import type { Browser, Page, Route } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import {
  customerWithCart,
  DEFAULT_DETAILS,
  field,
  fillCheckoutDetails,
  findOrders,
  sameCustomerWindow,
  waitForHydration,
} from "./helpers/checkout";
import { chooseCard, customerOnReview, findPayment, payOnFakeGateway } from "./helpers/payments";
import { expect, test } from "./helpers/users";

// specs/023-offline-forms T007, T018, T019, T022: forms held while offline, answers lost on the
// way, and the offline notice. Nothing here changes the catalog, so it runs in `chromium`.

const PRODUCT = "crimson-bloom-basket";

/** The one toast that says a form wasn't sent while offline (contracts/ui.md §2). */
function offlineToast(page: Page) {
  return page.locator('[data-slot="offline-toast"]');
}

/** Lets a Server Action POST reach the store, then drops its answer (research R9). */
async function dropActionAnswers(page: Page): Promise<() => Promise<void>> {
  const handler = async (route: Route) => {
    const request = route.request();
    if (request.method() === "POST" && request.headers()["next-action"]) {
      await route.fetch();
      await route.abort("internetdisconnected");
      return;
    }
    await route.continue();
  };
  await page.route("**/*", handler);
  return () => page.unroute("**/*", handler);
}

test.describe("a form sent while offline keeps the page (US1)", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`Add to cart offline stays on the product page and shows the offline toast (${locale})`, async ({ page, context }) => {
      await page.goto(`/${locale}/products/${PRODUCT}`);
      await waitForHydration(page);
      const heading = await page.locator("h1").first().textContent();
      const cart = page.locator('[data-slot="header-cart"]');
      const cartName = await cart.evaluate((element) => element.textContent ?? "");

      await context.setOffline(true);
      await page.locator('[data-slot="add-to-cart-button"]').click();

      await expect(page.locator("h1").first()).toHaveText(heading ?? "");
      const toast = offlineToast(page);
      await expect(toast).toBeVisible();
      await expect(toast).toContainText(locale === "en" ? "You're offline" : "أنت غير متصل بالإنترنت");
      await expect(toast).toContainText(
        locale === "en"
          ? "Nothing was sent. Press again once you're connected."
          : "لم يُرسل شيء. اضغط مرة أخرى عند عودة الاتصال.",
      );
      await expect(cart).toHaveText(cartName);

      // A second press while offline doesn't stack another toast; its icon glows instead.
      await page.locator('[data-slot="add-to-cart-button"]').click();
      await expect(toast).toHaveCount(1);
      await expect(toast.locator("[data-nudge]")).toHaveCount(1);

      // Back online, it closes by itself, so it never claims a send failed that would now work.
      await context.setOffline(false);
      await expect(toast).toBeHidden();
      await page.locator('[data-slot="add-to-cart-button"]').click();
      await expect(cart).not.toHaveText(cartName);
    });
  }

  test("checkout details keep every value offline, then continue once connected", async ({ page, context }) => {
    await customerWithCart(page, [[PRODUCT, 1]]);
    await page.goto("/en/checkout");
    const details = await fillCheckoutDetails(page);

    await context.setOffline(true);
    await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();

    await expect(offlineToast(page)).toBeVisible();
    await expect(page).toHaveURL(/\/en\/checkout$/);
    for (const name of ["recipientName", "recipientPhone", "addressStreet", "addressArea", "addressCity", "addressNotes", "giftMessage"] as const) {
      await expect(field(page, name)).toHaveValue(details[name]);
    }
    await expect(page.locator(`input[name="deliverySlot"][value="${DEFAULT_DETAILS.deliverySlot}"]`)).toBeChecked();

    await context.setOffline(false);
    await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
    await expect(page).toHaveURL(/\/en\/checkout\/review$/);
  });

  test("the admin product form keeps its values offline", async ({ page, context }) => {
    await signUpAdminAndLogIn(page);
    await page.goto("/en/admin/products/new");
    await waitForHydration(page);
    const name = page.getByLabel("Name in English");
    await name.fill("Offline test bouquet");

    await context.setOffline(true);
    await page.locator('[data-slot="product-form"] button[type="submit"]').last().click();

    await expect(offlineToast(page)).toBeVisible();
    await expect(page).toHaveURL(/\/en\/admin\/products\/new$/);
    await expect(name).toHaveValue("Offline test bouquet");
    await context.setOffline(false);
  });
});

test.describe("a lost answer never makes a second order or charge (US2)", () => {
  async function secondWindowOnReview(page: Page, browser: Browser) {
    return sameCustomerWindow(page, browser, "/en/checkout/review");
  }

  test("Place order: the answer is lost, pressing again opens the same order", async ({ page, browser }) => {
    const account = await customerOnReview(page);
    const second = await secondWindowOnReview(page, browser);
    await waitForHydration(page);

    const restore = await dropActionAnswers(page);
    await page.locator('input[name="codConfirmed"]').check();
    await page.locator('[data-slot="place-order"] button[type="submit"]').click();

    await expect(page.getByRole("heading", { name: "We couldn't reach the store" })).toBeVisible();
    await expect(page.getByText("we can't confirm whether your last action went through")).toBeVisible();
    await expect(page.getByRole("link", { name: "My orders" })).toHaveAttribute("href", "/en/orders");
    await restore();
    await expect.poll(async () => (await findOrders(account.email)).length).toBe(1);

    // The same review page, still open elsewhere, places it again: the existing order opens.
    await second.locator('input[name="codConfirmed"]').check();
    await second.locator('[data-slot="place-order"] button[type="submit"]').click();
    const [order] = await findOrders(account.email);
    await expect(second).toHaveURL(new RegExp(`/en/orders/${order.order_number}`));
    expect(await findOrders(account.email)).toHaveLength(1);
    await second.context().close();
  });

  test("card payment: the answer is lost, the order is still paid only once", async ({ page, browser }) => {
    const account = await customerOnReview(page);
    const second = await secondWindowOnReview(page, browser);
    await waitForHydration(page);

    const restore = await dropActionAnswers(page);
    await chooseCard(page);
    await page.locator('[data-slot="place-order"] button[type="submit"]').click();
    await expect(page.getByRole("heading", { name: "We couldn't reach the store" })).toBeVisible();
    await restore();
    await expect.poll(async () => (await findOrders(account.email)).length).toBe(1);

    await chooseCard(second);
    await second.locator('[data-slot="place-order"] button[type="submit"]').click();
    await expect(second).toHaveURL(/\/en\/payments\/test-gateway\/fake_cs_[^/?]+$/);
    await payOnFakeGateway(second, "pay");
    const [order] = await findOrders(account.email);
    await expect(second).toHaveURL(new RegExp(`/en/orders/${order.order_number}`));

    await expect.poll(async () => (await findPayment(order.order_number)).payment_status).toBe("PAID");
    const payment = await findPayment(order.order_number);
    expect(payment.attempts).toHaveLength(1);
    expect(await findOrders(account.email)).toHaveLength(1);
    await second.context().close();
  });

  test("a server error still shows the general error page (FR-012)", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT}`);
    await waitForHydration(page);
    await page.route("**/*", async (route) => {
      const request = route.request();
      if (request.method() === "POST" && request.headers()["next-action"]) {
        await route.fulfill({ status: 500, contentType: "text/plain", body: "Internal Server Error" });
        return;
      }
      await route.continue();
    });
    await page.locator('[data-slot="add-to-cart-button"]').click();
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "We couldn't reach the store" })).toHaveCount(0);
  });
});

test.describe("a slim notice while offline (US3)", () => {
  for (const locale of ["en", "ar"] as const) {
    test(`the notice shows in the header while offline, stays in view, and leaves without a reload (${locale})`, async ({ page, context }) => {
      await page.goto(`/${locale}`);
      await waitForHydration(page);
      const notice = page.locator('[data-slot="offline-notice"]');
      await expect(notice).toBeHidden();

      await context.setOffline(true);
      await expect(notice).toBeVisible();
      await expect(notice).toHaveText(
        locale === "en"
          ? "You're offline. Forms won't send until you're connected again."
          : "أنت غير متصل بالإنترنت. لن تُرسل النماذج حتى يعود الاتصال.",
      );
      await expect(page.locator('[data-slot="offline-notice-live"]')).toContainText(locale === "en" ? "You're offline." : "أنت غير متصل");
      // Part of the sticky header: it stays in view after scrolling down the page.
      await expect(page.locator("header").first().locator('[data-slot="offline-notice"]')).toHaveCount(1);
      await page.mouse.wheel(0, 2000);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
      await expect(notice).toBeInViewport();

      await context.setOffline(false);
      await expect(notice).toBeHidden();
    });
  }
});

test.describe("the offline notice opens and closes smoothly (US3, motion)", () => {
  // A motion test opens its own setting (CLAUDE.md "E2E tests run with reduced motion").
  test.use({ reducedMotion: "no-preference" });

  /**
   * Pauses the notice's row transition halfway; returns the header's height then. The
   * test stretches the transition to 2 s first, so a busy machine can't let it finish unseen.
   */
  async function headerHeightHalfway(page: Page): Promise<number> {
    return page.evaluate(async () => {
      const notice = document.querySelector('[data-slot="offline-notice"]');
      if (!notice) throw new Error("No notice");
      const deadline = performance.now() + 2000;
      let row: Animation | undefined;
      while (!row && performance.now() < deadline) {
        row = notice
          .getAnimations()
          .find((animation) => (animation as CSSTransition).transitionProperty === "grid-template-rows");
        if (!row) await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      if (!row) throw new Error("No row transition");
      row.pause();
      row.currentTime = 1000;
      const height = document.querySelector("header")?.getBoundingClientRect().height ?? -1;
      row.finish();
      return height;
    });
  }

  test("the space opens and closes gradually instead of jumping", async ({ page, context }) => {
    await page.goto("/en/about");
    await waitForHydration(page);
    await page.addStyleTag({
      content: ".offline-notice, .offline-notice-bar { transition-duration: 2s !important; }",
    });
    const header = page.locator("header").first();
    const closed = (await header.boundingBox())?.height ?? 0;
    await context.setOffline(true);
    const halfwayIn = await headerHeightHalfway(page);
    const bar = page.locator('[data-slot="offline-notice"]');
    await expect(bar).toBeVisible();
    const opened = (await header.boundingBox())?.height ?? 0;
    expect(opened).toBeGreaterThan(closed + 20);
    expect(halfwayIn).toBeGreaterThan(closed + 1);
    expect(halfwayIn).toBeLessThan(opened - 1);

    await context.setOffline(false);
    const halfwayOut = await headerHeightHalfway(page);
    expect(halfwayOut).toBeGreaterThan(closed + 1);
    expect(halfwayOut).toBeLessThan(opened - 1);
    await expect(bar).toBeHidden();
  });
});

test.describe("on a phone (US3)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the mobile menu opens right under the taller header while offline", async ({ page, context }) => {
    await page.goto("/en/shop");
    await waitForHydration(page);
    await context.setOffline(true);
    const notice = page.locator('[data-slot="offline-notice"]');
    await expect(notice).toBeVisible();
    await expect.poll(async () => (await notice.boundingBox())?.height ?? 0).toBeGreaterThan(20);

    await page.getByRole("button", { name: "Open menu" }).click();
    const panel = page.locator("#mobile-menu-panel");
    await expect(panel).toBeVisible();
    const header = await page.locator("header").first().boundingBox();
    const top = (await panel.boundingBox())?.y ?? 0;
    expect(header).not.toBeNull();
    expect(Math.abs(top - (header?.y ?? 0) - (header?.height ?? 0))).toBeLessThanOrEqual(2);
  });
});
