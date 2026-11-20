import { addDays } from "../../src/lib/checkout/delivery-date";
import {
  comfortableDate,
  continueToReview,
  currentWindow,
  customerWithCart,
  fillCheckoutDetails,
  findOrders,
  submitPlaceOrder,
  waitForHydration,
} from "./helpers/checkout";
import { expect, sql, test } from "./helpers/users";

// specs/007-checkout US3: the delivery date picker (FR-010–FR-012, FR-011a, research R2, R3).

// Each test signs up, verifies, logs in and fills a cart before checking out.
test.describe.configure({ timeout: 90_000 });

test("the picker allows only the delivery window and works with the keyboard", async ({ page }) => {
  await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await waitForHydration(page);
  const window = currentWindow();

  const hint = page.locator('[data-slot="delivery-date-hint"]');
  // Same-day is open while any slot is still bookable today (012 FR-003b).
  const sameDayOpen = window.earliest === window.today;
  await expect(hint).toContainText(sameDayOpen ? "for delivery today" : "The earliest date is tomorrow");

  const trigger = page.locator('[data-slot="delivery-date-trigger"]');
  await expect(trigger).toContainText("Choose a date");
  await trigger.click();
  const calendar = page.locator('[data-slot="calendar"]');
  await expect(calendar).toBeVisible();

  const before = addDays(window.earliest, -1);
  if (before.slice(0, 7) === window.earliest.slice(0, 7)) {
    await expect(calendar.locator(`[data-day="${before}"]`)).toHaveAttribute("data-disabled", "true");
  }
  await expect(calendar.locator(`[data-day="${window.earliest}"]`)).not.toHaveAttribute("data-disabled", "true");

  // Escape closes the picker and returns focus to the button.
  await page.keyboard.press("Escape");
  await expect(calendar).toBeHidden();
  await expect(trigger).toBeFocused();

  // Arrow keys move between days, Enter chooses one.
  await trigger.click();
  await expect(calendar.locator("button:focus")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(calendar).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page.locator('input[type="hidden"][name="deliveryDate"]')).toHaveValue(addDays(window.earliest, 1));
});

test("the picker is Arabic and right to left, with Western digits", async ({ page }) => {
  await customerWithCart(page, [["sunset-tulips", 1]], "ar");
  await page.goto("/ar/checkout");
  await waitForHydration(page);
  await page.locator('[data-slot="delivery-date-trigger"]').click();
  const calendar = page.locator('[data-slot="calendar"]');
  await expect(calendar.locator("[dir='rtl']").first()).toBeAttached();
  const text = (await calendar.innerText()) ?? "";
  expect(text).toMatch(/[؀-ۿ]/);
  expect(text).not.toMatch(/[٠-٩]/);
  expect(text).toMatch(/\d/);
});

test("a draft whose date has passed cannot be placed", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await page.goto("/en/checkout");
  await fillCheckoutDetails(page, { deliveryDate: comfortableDate() });
  await continueToReview(page);

  await sql(
    "update checkout_drafts set delivery_date = $2::date where user_id = (select id from users where email = $1)",
    [account.email.toLowerCase(), addDays(currentWindow().today, -1)],
  );
  // Placing from the summary that was already open is refused by the server.
  await submitPlaceOrder(page);
  await expect(page.locator('[data-slot="place-order-error"]')).toContainText("no longer available");
  await expect(page.locator('[data-slot="place-order-error"]').getByRole("link", { name: "Choose a new date" })).toBeVisible();

  // A fresh summary shows the notice and only the "Edit details" link.
  await page.reload();
  await expect(page.locator('[data-slot="date-unavailable"]')).toContainText("no longer available");
  await expect(page.getByRole("link", { name: "Edit details" })).toBeVisible();
  await expect(page.locator('[data-slot="place-order"]')).toHaveCount(0);
  expect(await findOrders(account.email)).toHaveLength(0);
});
