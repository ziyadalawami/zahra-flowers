import "server-only";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/email/send-email";
import { buildOrderConfirmationEmail } from "@/lib/email/templates/order-confirmation";
import { buildOrderStatusEmail } from "@/lib/email/templates/order-status";
import { logOrderEmailEvent } from "./log";
import { readOrderForEmail } from "./order-email-store";
import { buildOrderEmailView } from "./order-email-view";
import { statusEmailKind, type OrderStatusValue, type StatusChangeActorValue } from "./order-status";

/**
 * Sends the order emails (specs/014-order-emails research R1). The Server Actions call these
 * inside `after()`, once the change is committed and the response has gone. Each email is tried
 * exactly once (clarification Q1). A failure is logged with ids only and never thrown: the order or
 * status change has already happened and must not be undone (FR-020).
 */

function describeFailure(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : "unknown";
}

export async function sendOrderConfirmationEmail(orderId: string): Promise<void> {
  try {
    const row = await readOrderForEmail(orderId);
    if (!row) {
      logOrderEmailEvent("order email failed", { orderId, type: "orderConfirmation", reason: "orderMissing" });
      return;
    }
    const view = buildOrderEmailView(row, { baseUrl: env.BETTER_AUTH_URL });
    const email = buildOrderConfirmationEmail(view, { timeZone: env.STORE_TIME_ZONE, baseUrl: env.BETTER_AUTH_URL });
    try {
      await sendEmail({
        ...email,
        to: view.to,
        type: "orderConfirmation",
        locale: view.locale,
        meta: { orderNumber: view.orderNumber },
      });
      logOrderEmailEvent("order email sent", { orderId, orderNumber: view.orderNumber, type: "orderConfirmation" });
    } catch (error) {
      logOrderEmailEvent("order email failed", {
        orderId,
        orderNumber: view.orderNumber,
        type: "orderConfirmation",
        reason: describeFailure(error),
      });
    }
  } catch (error) {
    logOrderEmailEvent("order email failed", { orderId, type: "orderConfirmation", reason: describeFailure(error) });
  }
}

export type StatusEmailInput = {
  orderId: string;
  from: OrderStatusValue;
  to: OrderStatusValue;
  actor: StatusChangeActorValue;
  /** When the change was saved (the `order_status_changes` row), shown in the email. */
  changedAt: Date;
};

export async function sendOrderStatusEmail({ orderId, from, to, actor, changedAt }: StatusEmailInput): Promise<void> {
  try {
    const row = await readOrderForEmail(orderId);
    if (!row) {
      logOrderEmailEvent("order email failed", { orderId, type: "orderStatus", status: to, reason: "orderMissing" });
      return;
    }
    const view = buildOrderEmailView(row, { baseUrl: env.BETTER_AUTH_URL });
    const email = buildOrderStatusEmail(
      view,
      { kind: statusEmailKind({ from, to, actor }), to, changedAt },
      { timeZone: env.STORE_TIME_ZONE, baseUrl: env.BETTER_AUTH_URL },
    );
    try {
      await sendEmail({
        ...email,
        to: view.to,
        type: "orderStatus",
        locale: view.locale,
        meta: { orderNumber: view.orderNumber, status: to },
      });
      logOrderEmailEvent("order email sent", { orderId, orderNumber: view.orderNumber, type: "orderStatus", status: to });
    } catch (error) {
      logOrderEmailEvent("order email failed", {
        orderId,
        orderNumber: view.orderNumber,
        type: "orderStatus",
        status: to,
        reason: describeFailure(error),
      });
    }
  } catch (error) {
    logOrderEmailEvent("order email failed", { orderId, type: "orderStatus", status: to, reason: describeFailure(error) });
  }
}
