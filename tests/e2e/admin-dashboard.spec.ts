import type { Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { formatPrice } from "./helpers/cart";
import {
  cleanUpDashboardData,
  insertDashboardOrder,
  insertDashboardUser,
  privateWindow,
  productBySlug,
  type IsoDate,
} from "./helpers/dashboard";
import { expect, logIn, signUpAndVerify, test } from "./helpers/users";

// specs/022-admin-dashboard (tasks T013, T018, T022, T026, T030, T036): the admin home page's
// figures. Orders and accounts are inserted into a private window of past days (research R12),
// and the page is opened on a custom range over that window, so only this file's data counts.

type Locale = "en" | "ar";

/** Opens the dashboard on a custom range from the first to the last of `days`. */
async function openRange(page: Page, days: readonly IsoDate[], locale: Locale = "en") {
  await page.goto(`/${locale}/admin?range=custom&from=${days[0]}&to=${days[days.length - 1]}`);
}

/** The store's calendar date `offset` days from now (the dashboard's "today" is the store's). */
function storeDate(offset = 0): IsoDate {
  const zone = process.env.STORE_TIME_ZONE ?? "Asia/Riyadh";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
  return new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
}

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

function card(page: Page, name: "totalSales" | "paidOrders" | "averageOrder" | "newCustomers") {
  return page.locator(`[data-slot="dashboard-card"][data-card="${name}"] [data-slot="dashboard-card-value"]`);
}

// --- contracts/statistics.md "Worked example" ---------------------------------------------------

type Product = { id: string; nameEn: string; nameAr: string };

const worked = {
  days: [] as IsoDate[],
  orderNumbers: [] as string[],
  userIds: [] as string[],
  /** Three seeded products standing for "rose", "tulip" and "lily" (read only). */
  rose: undefined as unknown as Product,
  tulip: undefined as unknown as Product,
  lily: undefined as unknown as Product,
};

function line(product: Product, unitPriceMinor: number, quantity: number) {
  return {
    productId: product.id,
    nameEn: product.nameEn,
    nameAr: product.nameAr,
    unitPriceMinor,
    quantity,
  };
}

async function arrangeWorkedExample() {
  const days = await privateWindow(3);
  const [d1, d2, d3] = days;
  const before = new Date(Date.parse(`${d1}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const rose = await productBySlug("coral-garden-rose");
  const tulip = await productBySlug("tulip-carnival");
  const lily = await productBySlug("ranunculus-stems");
  const buyer = await insertDashboardUser({ createdOn: before });
  const userIds = [
    buyer,
    await insertDashboardUser({ createdOn: d2 }),
    await insertDashboardUser({ createdOn: d2 }),
    await insertDashboardUser({ createdOn: d2, isAdmin: true }),
  ];
  const orders = [
    // A: card, paid D1, Preparing; rose × 2 at 40.00 plus a 20.00 delivery fee.
    {
      placedOn: d1,
      paidOn: d1,
      method: "CARD",
      status: "PREPARING",
      deliveryFeeMinor: 2000,
      lines: [line(rose, 4000, 2)],
    },
    // B: cash, placed D1, delivered (paid) D3.
    {
      placedOn: d1,
      paidOn: d3,
      method: "CASH_ON_DELIVERY",
      status: "DELIVERED",
      lines: [line(tulip, 6000, 1)],
    },
    // C: cash on its way, unpaid.
    {
      placedOn: d2,
      method: "CASH_ON_DELIVERY",
      status: "OUT_FOR_DELIVERY",
      lines: [line(rose, 4500, 1)],
    },
    // D: card, paid D2, then cancelled (refund needed).
    {
      placedOn: d2,
      paidOn: d2,
      method: "CARD",
      status: "CANCELLED",
      lines: [line(tulip, 4000, 2)],
    },
    // E: card, Pending, unpaid, no payment deadline.
    {
      placedOn: d3,
      method: "CARD",
      status: "PENDING",
      lines: [line(rose, 3000, 1)],
    },
    // F: cash, placed before the window, delivered (paid) D2.
    {
      placedOn: before,
      paidOn: d2,
      method: "CASH_ON_DELIVERY",
      status: "DELIVERED",
      lines: [line(lily, 1000, 5)],
    },
    // G: card, Pending, unpaid, deadline passed: the page's sweep cancels it (FR-020).
    {
      placedOn: d3,
      method: "CARD",
      status: "PENDING",
      overdue: true,
      lines: [line(rose, 2500, 1)],
    },
  ] as const;
  const orderNumbers: string[] = [];
  for (const order of orders) {
    orderNumbers.push(
      await insertDashboardOrder({
        userId: buyer,
        ...order,
        lines: [...order.lines],
      }),
    );
  }
  Object.assign(worked, { days, orderNumbers, userIds, rose, tulip, lily });
}

test.describe("the worked example", () => {
  test.describe.configure({ mode: "serial", timeout: 120_000 });

  test.beforeAll(async () => {
    await arrangeWorkedExample();
  });

  test.afterAll(async () => {
    await cleanUpDashboardData(worked.orderNumbers, worked.userIds);
  });

  test("the summary cards count paid, non-cancelled orders by the day they were paid (US1-1–US1-5, SC-002)", async ({
    page,
  }) => {
    await signUpAdminAndLogIn(page);
    await openRange(page, worked.days);
    await expect(card(page, "totalSales")).toHaveText(formatPrice(21000));
    await expect(card(page, "paidOrders")).toHaveText("3");
    await expect(card(page, "averageOrder")).toHaveText(formatPrice(7000));
    // The admin account created on D2 is staff, not a new customer.
    await expect(card(page, "newCustomers")).toHaveText("2");

    // A sale counts on the day it was paid: D1 alone has order A only.
    await openRange(page, worked.days.slice(0, 1));
    await expect(card(page, "totalSales")).toHaveText(formatPrice(10000));
    await expect(card(page, "paidOrders")).toHaveText("1");
    await expect(card(page, "newCustomers")).toHaveText("0");
  });

  test("the Arabic dashboard reads right to left with Western digits (US1-6)", async ({ page }) => {
    await signUpAdminAndLogIn(page);
    await openRange(page, worked.days, "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("لوحة المعلومات");
    await expect(card(page, "totalSales")).toHaveText(formatPrice(21000, "ar"));
    await expect(card(page, "paidOrders")).toHaveText("3");
    await expect(page.locator('[data-slot="dashboard-card"][data-card="paidOrders"]')).toContainText(
      "الطلبات المدفوعة",
    );
    // Time runs right to left: the first day's bar is to the right of the last one (US3-2).
    const bars = page.locator('[data-slot="dashboard-chart-bar"]');
    const firstBox = await bars.first().boundingBox();
    const lastBox = await bars.last().boundingBox();
    expect(firstBox !== null && lastBox !== null && firstBox.x > lastBox.x).toBe(true);
    // Dates use Arabic month names with Western digits.
    const firstRow = page.locator('[data-slot="dashboard-chart-table"] tbody th').first();
    await expect(firstRow).toHaveText(/[0-9]+ [؀-ۿ]+ [0-9]{4}/);
  });

  test("the chart counts every order placed each day except cancelled ones (US3-1, US3-3, US3-5, FR-020)", async ({
    page,
  }) => {
    await signUpAdminAndLogIn(page);
    await openRange(page, worked.days);
    const [d1, d2, d3] = worked.days;
    await expect(page.locator('[data-slot="dashboard-chart-bar"]')).toHaveCount(3);
    // D2: C counts, D is cancelled. D3: E counts, G was cancelled by the page's own sweep.
    const expected = [
      [d1, "2"],
      [d2, "1"],
      [d3, "1"],
    ] as const;
    for (const [date, orders] of expected) {
      await expect(page.locator(`[data-slot="dashboard-chart-bar"][data-date="${date}"]`)).toHaveAttribute(
        "data-orders",
        orders,
      );
    }
    // Only the busiest day is labelled on the chart.
    await expect(page.locator('[data-slot="dashboard-chart-peak"]')).toHaveCount(1);
    await expect(page.locator('[data-slot="dashboard-chart-peak"]')).toHaveText("2");

    // The same numbers as text, reached and opened with the keyboard (US3-3).
    await page.locator('[data-slot="dashboard-chart-numbers"] summary').focus();
    await page.keyboard.press("Enter");
    const table = page.locator('[data-slot="dashboard-chart-table"]');
    await expect(table).toBeVisible();
    for (const [date, orders] of expected) {
      await expect(table.locator(`tr[data-date="${date}"] td`)).toHaveText(orders);
    }
  });

  test("top products count units from sales only, best first, linked to their admin pages (US4-1, US4-2)", async ({
    page,
  }) => {
    await signUpAdminAndLogIn(page);
    await openRange(page, worked.days);
    const rows = page.locator('[data-slot="dashboard-top-product"]');
    await expect(rows).toHaveCount(3);
    const expected = [
      { product: worked.lily, units: "5 sold", amount: formatPrice(5000) },
      { product: worked.rose, units: "2 sold", amount: formatPrice(8000) },
      { product: worked.tulip, units: "1 sold", amount: formatPrice(6000) },
    ];
    for (const [index, row] of expected.entries()) {
      const item = rows.nth(index);
      await expect(item.locator('[data-slot="dashboard-top-product-name"]')).toHaveText(row.product.nameEn);
      await expect(item).toContainText(row.units);
      await expect(item.locator('[data-slot="price"]')).toHaveText(row.amount);
      await expect(item.locator("a")).toHaveAttribute("href", `/en/admin/products/${row.product.id}`);
    }
  });

  test("orders by status count every order placed in the period and link to the order list (US5-1, US5-2)", async ({
    page,
  }) => {
    await signUpAdminAndLogIn(page);
    await openRange(page, worked.days);
    const expected = {
      PENDING: "1",
      PREPARING: "1",
      OUT_FOR_DELIVERY: "1",
      DELIVERED: "1",
      CANCELLED: "2",
    };
    for (const [status, count] of Object.entries(expected)) {
      const row = page.locator(`[data-slot="dashboard-status-count"][data-status="${status}"]`);
      await expect(row.locator('[data-slot="dashboard-status-orders"]')).toHaveText(count);
    }
    await page.locator('[data-slot="dashboard-status-count"][data-status="PENDING"] a').click();
    await expect(page).toHaveURL(/\/en\/admin\/orders\?status=PENDING$/);
    await expect(page.locator('[data-slot="order-status"]').first()).toHaveAttribute("data-status", "PENDING");
  });
});

test("a period without sales shows zeros, never an error (US1-4)", async ({ page }) => {
  const days = await privateWindow(2);
  await signUpAdminAndLogIn(page);
  await openRange(page, days);
  await expect(card(page, "totalSales")).toHaveText(formatPrice(0));
  await expect(card(page, "paidOrders")).toHaveText("0");
  await expect(card(page, "averageOrder")).toHaveText(formatPrice(0));
  await expect(card(page, "newCustomers")).toHaveText("0");
});

test("customers never see the dashboard (SC-006)", async ({ page }) => {
  const customer = await signUpAndVerify(page);
  await logIn(page, { email: customer.email });
  await page.goto("/en/admin");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator('[data-slot="dashboard-card"]')).toHaveCount(0);
});

test("a deleted product keeps the name it was sold with; ties go to the higher amount (US4-4, US4-5)", async ({
  page,
}) => {
  const days = await privateWindow(1);
  const rose = await productBySlug("coral-garden-rose");
  const buyer = await insertDashboardUser({ createdOn: days[0] });
  const orderNumber = await insertDashboardOrder({
    userId: buyer,
    placedOn: days[0],
    paidOn: days[0],
    method: "CARD",
    status: "DELIVERED",
    lines: [
      {
        productId: null,
        nameEn: "Retired bouquet",
        nameAr: "باقة متوقفة",
        unitPriceMinor: 1000,
        quantity: 3,
      },
      {
        productId: rose.id,
        nameEn: rose.nameEn,
        nameAr: rose.nameAr,
        unitPriceMinor: 2000,
        quantity: 3,
      },
    ],
  });
  try {
    await signUpAdminAndLogIn(page);
    await openRange(page, days);
    const rows = page.locator('[data-slot="dashboard-top-product"]');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('[data-slot="dashboard-top-product-name"]')).toHaveText(rose.nameEn);
    await expect(rows.nth(1).locator('[data-slot="dashboard-top-product-name"]')).toHaveText("Retired bouquet");
    await expect(rows.nth(1).locator("a")).toHaveCount(0);
    await expect(rows.nth(1)).toContainText("No longer in the shop");

    await openRange(page, days, "ar");
    await expect(rows.nth(1).locator('[data-slot="dashboard-top-product-name"]')).toHaveText("باقة متوقفة");
  } finally {
    await cleanUpDashboardData([orderNumber], [buyer]);
  }
});

test("an empty period shows the empty states (FR-019, US4-6)", async ({ page }) => {
  const days = await privateWindow(3);
  await signUpAdminAndLogIn(page);
  await openRange(page, days);
  await expect(page.locator('[data-slot="dashboard-chart-empty"]')).toHaveText("No orders were placed in this period.");
  await expect(page.locator('[data-slot="dashboard-chart-bar"]')).toHaveCount(3);
  await expect(page.locator('[data-slot="dashboard-top-products-empty"]')).toHaveText(
    "Nothing was sold in this period.",
  );
  await expect(page.locator('[data-slot="dashboard-status-orders"]')).toHaveText(["0", "0", "0", "0", "0"]);
});

// --- The period (US2) ----------------------------------------------------------------------------

test("each preset is one click away and stays in the address (US2-1, US2-4, SC-003)", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin");
  const range = (name: string) => page.locator(`[data-slot="dashboard-range"][data-range="${name}"]`);
  const bars = page.locator('[data-slot="dashboard-chart-bar"]');
  await expect(range("7d")).toHaveAttribute("aria-current", "page");
  await expect(bars).toHaveCount(7);

  await range("today").click();
  await expect(page).toHaveURL(/\/en\/admin\?range=today$/);
  await expect(range("today")).toHaveAttribute("aria-current", "page");
  await expect(range("7d")).not.toHaveAttribute("aria-current", "page");
  await expect(bars).toHaveCount(1);
  await expect(page.locator("main")).toContainText(`Today · `);

  await range("30d").click();
  await expect(page).toHaveURL(/\/en\/admin\?range=30d$/);
  await expect(bars).toHaveCount(30);

  // A reload and a fresh page with the same address show the same period.
  await page.reload();
  await expect(range("30d")).toHaveAttribute("aria-current", "page");
  const shared = await page.context().newPage();
  await shared.goto(page.url());
  await expect(shared.locator('[data-slot="dashboard-range"][data-range="30d"]')).toHaveAttribute(
    "aria-current",
    "page",
  );
  await shared.close();
});

test("a custom range covers both ends; a refused one says what to fix (US2-2, US2-3)", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin");
  const form = page.locator('[data-slot="dashboard-custom-range"]');
  const bars = page.locator('[data-slot="dashboard-chart-bar"]');

  await form.getByLabel("From").fill("2026-11-01");
  await form.getByLabel("To").fill("2026-11-15");
  await form.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/range=custom&from=2026-11-01&to=2026-11-15/);
  await expect(bars).toHaveCount(15);
  await expect(page.locator('[data-slot="dashboard-range"][data-range="custom"]')).toHaveAttribute(
    "aria-current",
    "page",
  );

  const refusals = [
    {
      from: "2026-11-15",
      to: "2026-11-01",
      key: "customOrder",
      text: "The start date is after the end date.",
    },
    {
      from: storeDate(-2),
      to: storeDate(1),
      key: "customFuture",
      text: "The range can't include future days.",
    },
    {
      from: storeDate(-366),
      to: storeDate(0),
      key: "customTooLong",
      text: "Choose a range of 366 days or fewer.",
    },
  ];
  for (const refusal of refusals) {
    await form.getByLabel("From").fill(refusal.from);
    await form.getByLabel("To").fill(refusal.to);
    await form.getByRole("button", { name: "Apply" }).click();
    const alert = page.locator('[data-slot="dashboard-period-error"]');
    await expect(alert).toHaveAttribute("data-error", refusal.key);
    await expect(alert).toContainText(refusal.text);
    await expect(alert).toContainText("Showing the last 7 days instead.");
    await expect(alert).toBeFocused();
    // The entered dates stay; the figures show the default period.
    await expect(form.getByLabel("From")).toHaveValue(refusal.from);
    await expect(form.getByLabel("To")).toHaveValue(refusal.to);
    await expect(bars).toHaveCount(7);
  }

  // A tampered address shows the default period, never an error page.
  for (const query of ["range=bogus", `range=${"x".repeat(80)}`, "range=custom&from=x&to=2026-01-01"]) {
    const response = await page.goto(`/en/admin?${query}`);
    expect(response?.status(), query).toBe(200);
    await expect(page.locator('[data-slot="dashboard-range"][data-range="7d"]')).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
});

test("choosing a period works without JavaScript (US2-5)", async ({ page, browser }) => {
  await signUpAdminAndLogIn(page);
  const context = await browser.newContext({
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
  });
  const noJs = await context.newPage();
  try {
    await noJs.goto("/en/admin");
    await noJs.locator('[data-slot="dashboard-range"][data-range="today"]').click();
    await expect(noJs).toHaveURL(/\/en\/admin\?range=today$/);
    await expect(noJs.locator('[data-slot="dashboard-chart-bar"]')).toHaveCount(1);

    const form = noJs.locator('[data-slot="dashboard-custom-range"]');
    await form.getByLabel("From").fill("2026-11-01");
    await form.getByLabel("To").fill("2026-11-10");
    await form.getByRole("button", { name: "Apply" }).click();
    await expect(noJs).toHaveURL(/range=custom&from=2026-11-01&to=2026-11-10/);
    await expect(noJs.locator('[data-slot="dashboard-chart-bar"]')).toHaveCount(10);

    await form.getByLabel("From").fill("2026-11-10");
    await form.getByLabel("To").fill("2026-11-01");
    await form.getByRole("button", { name: "Apply" }).click();
    await expect(noJs.locator('[data-slot="dashboard-period-error"]')).toHaveAttribute("data-error", "customOrder");
  } finally {
    await context.close();
  }
});

// --- Layout and accessibility (SC-005) -----------------------------------------------------------

test("no sideways scrolling or cut-off figures from 320 px to desktop, in both languages (SC-005, US3-4)", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signUpAdminAndLogIn(page);
  for (const locale of ["en", "ar"] as const) {
    for (const width of [320, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const query of ["", "?range=today", "?range=30d"]) {
        await page.goto(`/${locale}/admin${query}`);
        await expectNoSidewaysScroll(page);
        const cut = await page
          .locator('[data-slot="dashboard-card-value"]')
          .evaluateAll((values) => values.filter((value) => value.scrollWidth > value.clientWidth + 1).length);
        expect(cut, `${locale} ${width} ${query}`).toBe(0);
      }
    }
  }
});

test("the dashboard has no serious accessibility issues (SC-005)", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin");
  await expectNoSeriousA11yIssues(page);
  await page.goto("/ar/admin?range=30d");
  await expectNoSeriousA11yIssues(page);
  await page.goto("/en/admin?range=custom&from=2026-11-10&to=2026-11-01");
  await expect(page.locator('[data-slot="dashboard-period-error"]')).toBeVisible();
  await expectNoSeriousA11yIssues(page);
});
