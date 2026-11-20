"use server";

import { refresh, updateTag } from "next/cache";
import { authorizeAdminAction } from "@/lib/admin/access";
import { withAdminNonce, type AdminActionState } from "@/lib/admin/action-state";
import { logAdminEvent } from "@/lib/admin/log";
import { changeOrderStatus, readOrderStatus } from "@/lib/admin/order-admin-store";
import { orderStatusInputSchema, stockEffect } from "@/lib/admin/order-status-rules";
import { revalidateCatalog } from "@/lib/admin/revalidate-catalog";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import { parseOrderNumberParam } from "@/lib/checkout/order-rules";

export type OrderStatusActionData = {
  /** The status the admin chose, for the confirmation step. */
  newStatus?: string;
  /** The order's status now (after a success or a stale attempt). */
  currentStatus?: string;
  /**
   * The confirmation's stock sentence (specs/011-product-inventory contracts/ui-stock.md "Order
   * status confirmation"); absent when the stock doesn't change.
   */
  stockNote?: "stockRelease" | "stockTake" | "stockDeliveredNoRestock";
  /** A refused restore: the products that are short, in the page's language. */
  stockShortProducts?: string;
};

type State = AdminActionState<OrderStatusActionData>;

function fieldText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Changes an order's status in two steps (specs/008-admin-panel FR-020, FR-022, research R11,
 * R13): `review` only asks for confirmation; `confirm` runs the guarded update and records who
 * changed it. Passed straight to `useActionState`, so it works without JavaScript.
 */
export async function changeOrderStatusAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const orderNumber = parseOrderNumberParam(fieldText(formData, "orderNumber"));
  const returnPath = orderNumber ? `/admin/orders/${orderNumber}` : "/admin/orders";

  const auth = await authorizeAdminAction(locale, returnPath);
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const parsed = orderStatusInputSchema.safeParse({
    orderId: fieldText(formData, "orderId"),
    expectedStatus: fieldText(formData, "expectedStatus"),
    newStatus: fieldText(formData, "newStatus"),
    intent: fieldText(formData, "intent"),
  });
  if (!parsed.success) {
    const sameStatus = parsed.error.issues.some((issue) => issue.message === "statusUnchanged");
    return withAdminNonce(
      sameStatus ? { status: "unchanged" } : { status: "invalid", fieldErrors: { newStatus: "chooseStatus" } },
    );
  }
  const input = parsed.data;

  try {
    if (input.intent === "review") {
      const order = await readOrderStatus(input.orderId);
      if (!order) return withAdminNonce({ status: "deleted" });
      if (order.status !== input.expectedStatus) {
        return withAdminNonce({ status: "stale", data: { currentStatus: order.status } });
      }
      const effect = stockEffect({ from: order.status, to: input.newStatus, stockHeld: order.stockHeld });
      const stockNote =
        effect === "release"
          ? "stockRelease"
          : effect === "take"
            ? "stockTake"
            : order.status === "DELIVERED" && input.newStatus === "CANCELLED"
              ? "stockDeliveredNoRestock"
              : undefined;
      return withAdminNonce({
        status: "confirm",
        data: { newStatus: input.newStatus, ...(stockNote ? { stockNote } : {}) },
      });
    }

    const result = await changeOrderStatus({ ...input, adminId: auth.adminId });
    if (result.result === "notFound") return withAdminNonce({ status: "deleted" });
    if (result.result === "stale") {
      logAdminEvent("order status stale", "failure", {
        adminId: auth.adminId,
        orderId: input.orderId,
        orderNumber: result.orderNumber,
        from: input.expectedStatus,
        to: input.newStatus,
      });
      refresh();
      return withAdminNonce({ status: "stale", data: { currentStatus: result.currentStatus } });
    }
    if (result.result === "stockShort") {
      logAdminEvent("stock short on restore", "failure", {
        adminId: auth.adminId,
        orderId: input.orderId,
        productIds: result.products.map((product) => product.id),
      });
      const names = result.products.map((product) => (locale === "ar" ? product.nameAr : product.nameEn));
      return withAdminNonce({
        status: "error",
        data: { stockShortProducts: new Intl.ListFormat(locale, { type: "conjunction" }).format(names) },
      });
    }
    if (result.stockEffect !== "none") {
      logAdminEvent(result.stockEffect === "release" ? "stock released" : "stock retaken", "success", {
        adminId: auth.adminId,
        orderId: input.orderId,
        productIds: result.productIds,
      });
    }
    logAdminEvent("order status changed", "success", {
      adminId: auth.adminId,
      orderId: input.orderId,
      orderNumber: result.orderNumber,
      from: input.expectedStatus,
      to: input.newStatus,
    });
    // A cancelled order stops counting towards "Most popular" (specs/010-product-extras R8).
    updateTag("popularity");
    // A product that sold out or came back changes the shop's labels (specs/011-product-inventory R10).
    if (result.availabilityChanged) revalidateCatalog();
    // Customer order pages are dynamic and read the row, so only this page needs refreshing.
    refresh();
    return withAdminNonce({ status: "success", data: { currentStatus: input.newStatus } });
  } catch (error) {
    logAdminEvent("unexpected error", "failure", {
      adminId: auth.adminId,
      orderId: input.orderId,
      reason: `changeOrderStatus:${describeError(error)}`,
    });
    return withAdminNonce({ status: "error" });
  }
}
