import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { addDays } from "../../src/lib/checkout/delivery-date";
import { createOrdersFor, currentWindow } from "./helpers/checkout";
import { expect, sql, test } from "./helpers/users";

// specs/012-delivery-slots-fee US5: the admin order list shows and filters by delivery date and
// slot (FR-023). Orders are arranged by SQL on a random far-future date (the admin filter takes
// any date), so no other spec or earlier run has orders there; it never changes the delivery
// settings, so it runs in the parallel project.

test.describe.configure({ timeout: 120_000 });

const SLOT_MINUTES = { MORNING: [540, 720], EVENING: [960, 1200] } as const;

async function moveOrder(orderNumber: string, date: string, slot: keyof typeof SLOT_MINUTES | null): Promise<void> {
  const [start, end] = slot ? SLOT_MINUTES[slot] : [null, null];
  await sql(
    `update orders set delivery_date = $2::date, delivery_slot = $3::"DeliverySlotKey",
       slot_start_minute = $4, slot_end_minute = $5
      where order_number = $1`,
    [orderNumber, date, slot, start, end],
  );
}

test("the order list filters by delivery date and slot, with and without JavaScript", async ({ page, browser, baseURL }) => {
  const admin = await signUpAdminAndLogIn(page);
  const date = addDays(currentWindow().today, 400 + Math.floor(Math.random() * 20_000));
  const [morning, evening, older] = await createOrdersFor(admin.email, { pending: 3 });
  await moveOrder(morning, date, "MORNING");
  await moveOrder(evening, date, "EVENING");
  await moveOrder(older, date, null);

  const rows = page.locator('[data-slot="admin-order-list"] table tbody tr');
  const rowFor = (number: string) => rows.filter({ hasText: `${number.slice(0, 4)}-${number.slice(4)}` });

  await page.goto(`/en/admin/orders?date=${date}&slot=morning`);
  await expect(rows).toHaveCount(1);
  await expect(rowFor(morning)).toContainText("Morning");
  await expect(page.locator("#order-date")).toHaveValue(date);
  await expect(page.locator("#order-slot")).toHaveValue("morning");
  await expectNoSeriousA11yIssues(page);

  await page.goto(`/en/admin/orders?date=${date}`);
  await expect(rows).toHaveCount(3);
  await expect(rowFor(evening)).toContainText("Evening");

  await page.goto(`/en/admin/orders?date=${date}&slot=none`);
  await expect(rows).toHaveCount(1);
  await expect(rowFor(older)).toBeVisible();
  await expect(rowFor(older).locator('[data-slot="delivery-slot-text"]')).toHaveCount(0);

  // The filters combine with status and the number search.
  await page.goto(`/en/admin/orders?date=${date}&slot=evening&status=PENDING&q=${evening}`);
  await expect(rows).toHaveCount(1);
  await page.goto(`/en/admin/orders?date=${date}&slot=evening&status=DELIVERED`);
  await expect(page.locator('[data-slot="admin-order-list"]')).toHaveCount(0);

  // Invalid values are ignored.
  await page.goto(`/en/admin/orders?date=2026-02-30&slot=night&q=${morning}`);
  await expect(rows).toHaveCount(1);

  await page.goto(`/ar/admin/orders?date=${date}&slot=morning`);
  await expect(rows).toHaveCount(1);
  await expect(rowFor(morning)).toContainText("الصباح");
  await expectNoSeriousA11yIssues(page);

  // Without JavaScript: the plain GET form.
  const context = await browser.newContext({
    baseURL,
    storageState: await page.context().storageState(),
    javaScriptEnabled: false,
  });
  const noJs = await context.newPage();
  await noJs.goto("/en/admin/orders");
  await noJs.locator("#order-date").fill(date);
  await noJs.locator("#order-slot").selectOption("evening");
  await noJs.locator('[data-slot="order-list-filters"] button[type="submit"]').click();
  await expect(noJs).toHaveURL(new RegExp(`date=${date}.*slot=evening`));
  await expect(noJs.locator('[data-slot="admin-order-list"] table tbody tr')).toHaveCount(1);
  await context.close();
});
