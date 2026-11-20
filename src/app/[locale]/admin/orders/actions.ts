"use server";

import { refresh, updateTag } from "next/cache";
import { authorizeAdminAction } from "@/lib/admin/access";
import { withAdminNonce, type AdminActionState } from "@/lib/admin/action-state";
import { logAdminEvent } from "@/lib/admin/log";
import { changeOrderStatus, readOrderStatus } from "@/lib/admin/order-admin-store";
import { orderStatusInputSchema } from "@/lib/admin/order-status-rules";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import { parseOrderNumberParam } from "@/lib/checkout/order-rules";

export type OrderStatusActionData = {
  /** The status the admin chose, for the confirmation step. */
  newStatus?: string;
  /** The order's status now (after a success or a stale attempt). */
  currentStatus?: string;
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
      return withAdminNonce({ status: "confirm", data: { newStatus: input.newStatus } });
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
    logAdminEvent("order status changed", "success", {
      adminId: auth.adminId,
      orderId: input.orderId,
      orderNumber: result.orderNumber,
      from: input.expectedStatus,
      to: input.newStatus,
    });
    // A cancelled order stops counting towards "Most popular" (specs/010-product-extras R8).
    updateTag("popularity");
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
