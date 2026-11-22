import type { Page } from "@playwright/test";
import { waitForHydration } from "./checkout";
import { expect, sql } from "./users";

// specs/013-order-tracking-cancel: arranging and checking order statuses in the e2e specs.

export type StatusName = "Pending" | "Preparing" | "Out for delivery" | "Delivered" | "Cancelled";

/**
 * Changes an order's status in the admin panel (two steps) and waits for the success notice;
 * returns the confirmation's stock sentence, or null when there was none.
 */
export async function setOrderStatus(
  admin: Page,
  orderNumber: string,
  to: StatusName,
  { notify = true }: { notify?: boolean } = {},
): Promise<string | null> {
  await admin.goto(`/en/admin/orders/${orderNumber}`);
  await waitForHydration(admin);
  await admin.locator('[data-slot="order-status-form"]').getByRole("radio", { name: to, exact: true }).check();
  await admin.getByRole("button", { name: "Change status" }).click();
  const confirm = admin.locator('[data-slot="order-status-confirm"]');
  await expect(confirm).toBeVisible();
  const note = confirm.locator('[data-slot="order-status-stock-note"]');
  const sentence = (await note.count()) > 0 ? await note.textContent() : null;
  // "Notify the customer by email" starts ticked (specs/014-order-emails FR-005a).
  const notifyBox = confirm.getByRole("checkbox", { name: "Notify the customer by email" });
  await expect(notifyBox).toBeChecked();
  if (!notify) await notifyBox.uncheck();
  await confirm.getByRole("button", { name: "Yes, change it" }).click();
  await expect(admin.getByText(`The status is now ${to}`)).toBeVisible();
  return sentence;
}

/** Cancels the customer's own order from its page: "Cancel order", then "Yes, cancel order". */
export async function cancelAsCustomer(page: Page, orderNumber: string, locale: "en" | "ar" = "en"): Promise<void> {
  await page.goto(`/${locale}/orders/${orderNumber}`);
  await page.locator('[data-slot="cancel-order-form"] button[value="review"]').click();
  const confirm = page.locator('[data-slot="cancel-order-confirm"]');
  await expect(confirm).toBeVisible();
  await confirm.locator('button[value="confirm"]').click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/orders/${orderNumber}\\?notice=cancelled$`));
}

export async function orderStatus(orderNumber: string): Promise<string> {
  const [row] = await sql<{ status: string }>("select status::text as status from orders where order_number = $1", [
    orderNumber,
  ]);
  return row.status;
}

/** The order's recorded status changes, oldest first. */
export async function statusChanges(orderNumber: string) {
  return sql<{ from_status: string; to_status: string; actor: string }>(
    `select c.from_status::text as from_status, c.to_status::text as to_status, c.actor::text as actor
       from order_status_changes c join orders o on o.id = c.order_id
      where o.order_number = $1
      order by c.changed_at`,
    [orderNumber],
  );
}

/** Sets an order's status directly in the database, without a change record (arranging only). */
export async function forceOrderStatus(orderNumber: string, status: "PENDING" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED") {
  await sql("update orders set status = $2::order_status where order_number = $1", [orderNumber, status]);
}
