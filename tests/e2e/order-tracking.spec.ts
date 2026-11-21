import type { Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { createOrdersFor, customerWithCart } from "./helpers/checkout";
import { setOrderStatus } from "./helpers/orders";
import { expect, randomIp, test } from "./helpers/users";

// specs/013-order-tracking-cancel US1, US2 (FR-006–FR-011): the customer's status timeline after
// each staff change, in both languages and without JavaScript. Runs in the parallel `chromium`
// project: orders are inserted for fresh accounts, and no product is created or changed.

test.describe.configure({ timeout: 180_000 });

const STEPS = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
type Step = (typeof STEPS)[number];
type State = "done" | "current" | "upcoming";

async function adminPage(page: Page): Promise<Page> {
  const context = await page.context().browser()!.newContext({
    baseURL: new URL(page.url()).origin,
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const admin = await context.newPage();
  await signUpAdminAndLogIn(admin, "Admin Tracker");
  return admin;
}

function step(page: Page, status: Step) {
  return page.locator(`[data-slot="order-timeline"] li[data-step="${status}"]`);
}

/** Checks every step's state, which ones show a time, and that only the current one is `aria-current`. */
async function expectTimeline(page: Page, states: Partial<Record<Step, State>>, timed: readonly Step[]): Promise<void> {
  const timeline = page.locator('[data-slot="order-timeline"]');
  await expect(timeline).toBeVisible();
  for (const status of STEPS) {
    const expected = states[status];
    if (!expected) {
      await expect(step(page, status)).toHaveCount(0);
      continue;
    }
    await expect(step(page, status)).toHaveAttribute("data-state", expected);
    await expect(step(page, status).locator("time")).toHaveCount(timed.includes(status) ? 1 : 0);
  }
  // FR-010: exactly one current step, announced as such, and it is the one marked current.
  const current = Object.entries(states).filter(([, state]) => state === "current");
  await expect(timeline.locator('[aria-current="step"]')).toHaveCount(current.length);
  if (current.length === 1) {
    await expect(timeline.locator('[aria-current="step"]')).toHaveAttribute("data-step", current[0][0]);
  }
}

test("the timeline follows staff changes: forward, skipped and backward (US2-1–US2-4, FR-010)", async ({ page }) => {
  const customer = await customerWithCart(page, []);
  const [orderNumber, skipNumber] = await createOrdersFor(customer.email, { pending: 2 });
  const admin = await adminPage(page);

  await page.goto(`/en/orders/${orderNumber}`);
  await expectTimeline(page, { PENDING: "current", PREPARING: "upcoming", OUT_FOR_DELIVERY: "upcoming", DELIVERED: "upcoming" }, ["PENDING"]);
  await expect(step(page, "PENDING")).toContainText("Placed");
  await expect(page.locator('[data-slot="cancel-order-form"]')).toBeVisible();
  await expectNoSeriousA11yIssues(page);

  await setOrderStatus(admin, orderNumber, "Preparing");
  await page.reload();
  await expectTimeline(page, { PENDING: "done", PREPARING: "current", OUT_FOR_DELIVERY: "upcoming", DELIVERED: "upcoming" }, ["PENDING", "PREPARING"]);
  // FR-017: no cancel button, and the reason with a way to reach the store.
  await expect(page.locator('[data-slot="cancel-order-form"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="order-cancel-too-late"]')).toContainText("already preparing this order");
  await expect(page.locator('[data-slot="order-cancel-too-late"]').getByRole("link", { name: "Contact us" })).toHaveAttribute(
    "href",
    "/en/contact",
  );

  await setOrderStatus(admin, orderNumber, "Out for delivery");
  await page.reload();
  await expectTimeline(
    page,
    { PENDING: "done", PREPARING: "done", OUT_FOR_DELIVERY: "current", DELIVERED: "upcoming" },
    ["PENDING", "PREPARING", "OUT_FOR_DELIVERY"],
  );
  await expect(page.locator('[data-slot="order-cancel-too-late"]')).toContainText("on its way");

  // Backward: Out for delivery is not reached any more.
  await setOrderStatus(admin, orderNumber, "Preparing");
  await page.reload();
  await expectTimeline(page, { PENDING: "done", PREPARING: "current", OUT_FOR_DELIVERY: "upcoming", DELIVERED: "upcoming" }, ["PENDING", "PREPARING"]);

  // A skipped step is done without a time.
  await setOrderStatus(admin, skipNumber, "Out for delivery");
  await page.goto(`/en/orders/${skipNumber}`);
  await expectTimeline(page, { PENDING: "done", PREPARING: "done", OUT_FOR_DELIVERY: "current", DELIVERED: "upcoming" }, ["PENDING", "OUT_FOR_DELIVERY"]);

  // Delivered: every step done up to the current one, nothing upcoming, no cancel and no note.
  await setOrderStatus(admin, skipNumber, "Delivered");
  await page.reload();
  await expectTimeline(page, { PENDING: "done", PREPARING: "done", OUT_FOR_DELIVERY: "done", DELIVERED: "current" }, ["PENDING", "OUT_FOR_DELIVERY", "DELIVERED"]);
  await expect(page.locator('[data-slot="cancel-order-form"], [data-slot="order-cancel-too-late"]')).toHaveCount(0);

  await admin.context().close();
});

test("a store cancellation shows who cancelled and no upcoming steps (US2-5, FR-009, FR-011)", async ({ page }) => {
  const customer = await customerWithCart(page, []);
  const [orderNumber] = await createOrdersFor(customer.email, { pending: 1 });
  const admin = await adminPage(page);
  await setOrderStatus(admin, orderNumber, "Preparing");
  await setOrderStatus(admin, orderNumber, "Cancelled");

  await page.goto(`/en/orders/${orderNumber}`);
  await expectTimeline(page, { PENDING: "done", PREPARING: "done" }, ["PENDING", "PREPARING"]);
  const cancelled = page.locator('[data-slot="order-timeline"] li[data-state="cancelled"]');
  await expect(cancelled).toContainText("Cancelled");
  await expect(cancelled.locator("time")).toHaveCount(1);
  await expect(cancelled.locator('[data-slot="order-cancelled-by"]')).toHaveText("Cancelled by the store");
  // The store never shows which admin made a change.
  await expect(page.locator('[data-slot="order-confirmation"]')).not.toContainText("Admin Tracker");

  // The admin history names the admin.
  await admin.goto(`/en/admin/orders/${orderNumber}`);
  await expect(admin.locator('[data-slot="admin-order-history"]')).toContainText("by Admin Tracker");
  await admin.context().close();
});

test("the timeline works in Arabic, right to left, without JavaScript (US2, FR-006, FR-025)", async ({ page, browser, baseURL }) => {
  const customer = await customerWithCart(page, []);
  const [orderNumber] = await createOrdersFor(customer.email, { pending: 1 });
  const admin = await adminPage(page);
  await setOrderStatus(admin, orderNumber, "Preparing");
  await admin.context().close();

  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const noJs = await context.newPage();
  await noJs.goto(`/ar/orders/${orderNumber}`);
  await expect(noJs.locator("html")).toHaveAttribute("dir", "rtl");
  await expectTimeline(noJs, { PENDING: "done", PREPARING: "current", OUT_FOR_DELIVERY: "upcoming", DELIVERED: "upcoming" }, ["PENDING", "PREPARING"]);
  await expect(step(noJs, "PENDING")).toContainText("تم الطلب");
  await expect(step(noJs, "PREPARING")).toContainText("قيد التحضير");
  // Western digits in the times, as everywhere else on the site.
  await expect(step(noJs, "PREPARING").locator("time")).toHaveText(/[0-9]/);
  await context.close();

  // axe injects a script, so it runs on the same page with JavaScript on.
  await page.goto(`/ar/orders/${orderNumber}`);
  await expect(page.locator('[data-slot="order-timeline"]')).toBeVisible();
  await expectNoSeriousA11yIssues(page);
});
