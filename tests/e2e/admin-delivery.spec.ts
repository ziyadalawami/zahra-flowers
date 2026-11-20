import type { Browser, Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { formatPrice } from "./helpers/cart";
import { createOrdersFor, currentWindow, customerWithCart, waitForHydration } from "./helpers/checkout";
import { countSlotBookings, resetDeliverySettings } from "./helpers/delivery";
import { expect, logIn, randomIp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/012-delivery-slots-fee US4: staff manage the slots, their capacity and the fee
// (FR-016–FR-021, FR-024, SC-004). Serial `catalog-mutating` project: it changes global settings.

test.describe.configure({ timeout: 120_000 });

test.afterEach(async () => {
  await resetDeliverySettings({ capacity: 999 });
});

const form = (page: Page) => page.locator('[data-slot="delivery-settings-form"]');
const card = (page: Page, key: string) => page.locator(`[data-slot="delivery-slot-settings"][data-key="${key}"]`);

async function save(page: Page): Promise<void> {
  await form(page).getByRole("button", { name: "Save delivery settings" }).click();
}

async function settingsRows() {
  const slots = await sql<{ key: string; start_minute: number; end_minute: number; capacity: number; enabled: boolean }>(
    "select key::text as key, start_minute, end_minute, capacity, enabled from delivery_slots order by position",
  );
  const [settings] = await sql<{ fee_minor: number; version: number }>("select fee_minor, version from delivery_settings");
  return { slots, settings };
}

async function customerPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const page = await context.newPage();
  await customerWithCart(page, [["sunset-tulips", 1]]);
  return page;
}

test("an admin changes a slot and the fee, and checkout shows them", async ({ page, browser, baseURL }) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin/delivery");
  const nav = page.getByRole("navigation", { name: "Admin sections" });
  await expect(nav.getByRole("link", { name: "Delivery" })).toHaveAttribute("aria-current", "page");
  await expectNoSeriousA11yIssues(page);

  const evening = card(page, "EVENING");
  await evening.getByLabel("Starts").selectOption("1020");
  await evening.getByLabel("Ends").selectOption("1260");
  await evening.getByLabel("Orders per day").fill("4");
  await card(page, "MORNING").getByLabel("Offered to customers").uncheck();
  await form(page).getByLabel("Delivery fee").fill("7.50");
  await save(page);
  await expect(form(page)).toContainText("Saved.");

  const { slots, settings } = await settingsRows();
  expect(slots[2]).toMatchObject({ start_minute: 1020, end_minute: 1260, capacity: 4, enabled: true });
  expect(slots[0].enabled).toBe(false);
  expect(settings.fee_minor).toBe(750);

  const customer = await customerPage(browser, baseURL);
  await customer.goto("/en/checkout");
  await waitForHydration(customer);
  const eveningOption = customer.locator('[data-slot="delivery-slot-option"]:has(input[value="evening"])');
  await expect(eveningOption).toContainText("5:00");
  await expect(eveningOption).toContainText("9:00");
  await expect(customer.locator('[data-slot="delivery-slot-option"]:has(input[value="morning"])')).toContainText("Not available");
  await expect(customer.locator('[data-slot="charges-delivery-fee"]')).toHaveText(formatPrice(750));
  await customer.context().close();

  await page.goto("/ar/admin/delivery");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expectNoSeriousA11yIssues(page);
});

test("invalid values show field errors and change nothing", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  const before = await settingsRows();
  await page.goto("/en/admin/delivery");

  await card(page, "MORNING").getByLabel("Ends").selectOption("750");
  await card(page, "EVENING").getByLabel("Starts").selectOption("1200");
  await card(page, "AFTERNOON").getByLabel("Orders per day").fill("1000");
  await form(page).getByLabel("Delivery fee").fill("2.555");
  await save(page);

  await expect(form(page)).toContainText("This slot must start no earlier than the previous one ends.");
  await expect(form(page)).toContainText("The end must be after the start.");
  await expect(form(page)).toContainText("Enter a number from 0 to 999.");
  await expect(form(page)).toContainText("Use at most two decimal places.");
  // Typed values come back.
  await expect(form(page).getByLabel("Delivery fee")).toHaveValue("2.555");
  expect(await settingsRows()).toEqual(before);
});

test("a save over someone else's newer save is refused, keeping the typed values", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin/delivery");
  const second = await page.context().newPage();
  await second.goto("/en/admin/delivery");

  await form(second).getByLabel("Delivery fee").fill("3");
  await save(second);
  await expect(form(second)).toContainText("Saved.");

  await form(page).getByLabel("Delivery fee").fill("4");
  await save(page);
  await expect(form(page)).toContainText("Someone else saved these settings");
  await expect(form(page).getByLabel("Delivery fee")).toHaveValue("4");
  expect((await settingsRows()).settings.fee_minor).toBe(300);
});

test("the bookings table shows the next seven days with full slots marked", async ({ page }) => {
  const admin = await signUpAdminAndLogIn(page);
  const today = currentWindow().today;
  // Other specs may have orders today: fill the slot to exactly its capacity with one more.
  const booked = (await countSlotBookings(today, "AFTERNOON")) + 1;
  await sql("update delivery_slots set capacity = $1 where key = 'AFTERNOON'", [booked]);
  const [number] = await createOrdersFor(admin.email, { pending: 1 });
  await sql(
    `update orders set delivery_date = $2::date, delivery_slot = 'AFTERNOON', slot_start_minute = 720, slot_end_minute = 960
      where order_number = $1`,
    [number, today],
  );
  await page.goto("/en/admin/delivery");
  const table = page.locator('[data-slot="delivery-bookings"]');
  await expect(table.locator("tbody tr")).toHaveCount(7);
  const cell = table.locator(`tr[data-date="${today}"] [data-slot="delivery-bookings-cell"][data-key="AFTERNOON"]`);
  await expect(cell).toContainText(`${booked} / ${booked}`);
  await expect(cell).toContainText("Full");
});

test("customers can't open the page or save the form", async ({ page, browser, baseURL }) => {
  await signUpAdminAndLogIn(page);
  await page.goto("/en/admin/delivery");
  await form(page).getByLabel("Delivery fee").fill("9");
  const fields = await form(page).evaluate((element) =>
    Array.from(new FormData(element as HTMLFormElement).entries()).map(([name, value]) => [name, String(value)]),
  );
  const before = await settingsRows();

  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const customer = await context.newPage();
  const account = await signUpAndVerify(customer);
  await logIn(customer, { email: account.email });
  await customer.goto("/en/admin/delivery");
  await expect(customer).toHaveURL(/\/en$/);
  const response = await customer.request.post("/en/admin/delivery", {
    multipart: Object.fromEntries(fields),
    maxRedirects: 0,
  });
  expect(response.status()).toBeLessThan(500);
  await context.close();
  expect(await settingsRows()).toEqual(before);
});

test("the form saves and shows errors without JavaScript", async ({ page, browser, baseURL }) => {
  await signUpAdminAndLogIn(page);
  const context = await browser.newContext({
    baseURL,
    storageState: await page.context().storageState(),
    javaScriptEnabled: false,
  });
  const noJs = await context.newPage();
  await noJs.goto("/en/admin/delivery");
  await form(noJs).getByLabel("Delivery fee").fill("abc");
  await save(noJs);
  await expect(form(noJs)).toContainText("Enter an amount such as 5 or 7.50.");

  await form(noJs).getByLabel("Delivery fee").fill("6");
  await save(noJs);
  await expect(form(noJs)).toContainText("Saved.");
  expect((await settingsRows()).settings.fee_minor).toBe(600);
  await context.close();
});
