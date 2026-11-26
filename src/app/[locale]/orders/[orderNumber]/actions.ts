"use server";

import { randomUUID } from "node:crypto";
import { updateTag } from "next/cache";
import { redirect as redirectOutside } from "next/navigation";
import { after } from "next/server";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { revalidateCatalog } from "@/lib/admin/revalidate-catalog";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import { getSession } from "@/lib/auth/session";
import { loginHref } from "@/lib/checkout/access";
import { logCheckoutEvent } from "@/lib/checkout/log";
import { sendOrderConfirmationEmail, sendOrderStatusEmail } from "@/lib/checkout/order-email";
import { parseOrderNumberParam } from "@/lib/checkout/order-rules";
import { cancelOrderByCustomer, type CustomerCancelResult } from "@/lib/checkout/order-status-store";
import { readOrderForOwner } from "@/lib/checkout/order-store";
import { logPaymentEvent } from "@/lib/payments/log";
import { closeSessionsAfterCancel, startPaymentAttempt, switchToCash } from "@/lib/payments/payment-store";

/**
 * The form's state. `confirm` shows the confirmation panel; the order details in it come from the
 * page, which already has them. Stamped with a nonce so each answer remounts the form.
 */
export type CancelOrderState = { status: "idle" | "confirm" | "error"; nonce?: string };

export type CancelOrderNotice = "cancelled" | "alreadyCancelled" | "notCancellable";

function answer(status: CancelOrderState["status"]): CancelOrderState {
  return { status, nonce: randomUUID() };
}

function toOrderPage(locale: AppLocale, orderNumber: string, notice?: CancelOrderNotice): never {
  return redirect({
    href: notice ? { pathname: `/orders/${orderNumber}`, query: { notice } } : `/orders/${orderNumber}`,
    locale,
  });
}

/**
 * The customer cancels their own Pending order in two steps (specs/013-order-tracking-cancel
 * FR-012–FR-016, research R6, contracts/routes-and-actions.md "cancelOrderAction"):
 * `intent=review` checks and asks for confirmation, `intent=confirm` cancels, `intent=keep` goes
 * back. Passed straight to `useActionState` (never `.bind()`), so it works without JavaScript; the
 * user comes only from the session. Every outcome of a confirm redirects to the order page, which
 * renders the fresh status, timeline and notice.
 */
export async function cancelOrderAction(_previous: CancelOrderState, formData: FormData): Promise<CancelOrderState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return answer("error");
  const rawNumber = formData.get("orderNumber");
  const orderNumber = typeof rawNumber === "string" ? parseOrderNumberParam(rawNumber) : null;
  if (!orderNumber) return redirect({ href: "/orders", locale });

  const intent = formData.get("intent");
  if (intent === "keep") return answer("idle");

  const session = await getSession();
  if (!session) {
    return redirect({ href: loginHref(locale, `/orders/${orderNumber}`, "orders"), locale });
  }
  const userId = session.user.id;

  if (intent !== "confirm") {
    let status: string | null;
    try {
      status = (await readOrderForOwner(userId, orderNumber))?.status ?? null;
    } catch (error) {
      logCheckoutEvent("unexpected error", { userId, orderNumber, reason: `cancelOrderReview:${describeError(error)}` });
      return answer("error");
    }
    // Someone else's order and an unknown number look alike: the order page 404s (FR-015).
    if (status === null) return orderGone(locale, orderNumber, userId, "cancel");
    if (status === "CANCELLED") return toOrderPage(locale, orderNumber, "alreadyCancelled");
    if (status !== "PENDING") return toOrderPage(locale, orderNumber, "notCancellable");
    return answer("confirm");
  }

  let result: CustomerCancelResult;
  try {
    result = await cancelOrderByCustomer({ userId, orderNumber });
  } catch (error) {
    logCheckoutEvent("unexpected error", { userId, orderNumber, reason: `cancelOrder:${describeError(error)}` });
    return answer("error");
  }

  switch (result.result) {
    case "cancelled":
      logCheckoutEvent("order cancelled by customer", { userId, orderId: result.orderId, orderNumber });
      logCheckoutEvent("stock released", { userId, orderId: result.orderId, productIds: result.productIds });
      // A cancelled order stops counting towards "Most popular" (specs/010-product-extras R8), and a
      // product back on sale changes the shop's labels (specs/011-product-inventory R10). Slot
      // bookings are counted live, so the slot frees itself (specs/012).
      updateTag("popularity");
      if (result.restocked) revalidateCatalog();
      {
        // Customer cancellations always email, once the response is sent (specs/014-order-emails
        // FR-005a, research R1).
        const { orderId, changedAt } = result;
        after(() => sendOrderStatusEmail({ orderId, from: "PENDING", to: "CANCELLED", actor: "CUSTOMER", changedAt }));
        // An unpaid card order can't be paid any more (specs/015-card-payments research R10).
        after(() => closeSessionsAfterCancel(orderId));
      }
      return toOrderPage(locale, orderNumber, "cancelled");
    case "alreadyCancelled":
      return toOrderPage(locale, orderNumber, "alreadyCancelled");
    case "notCancellable":
      logCheckoutEvent("order cancel refused", { userId, orderNumber, status: result.currentStatus });
      return toOrderPage(locale, orderNumber, "notCancellable");
    case "notFound":
      return orderGone(locale, orderNumber, userId, "cancel");
  }
}

/** The `?payment=` answers the order page shows (specs/015-card-payments contracts/payments.md). */
export type PaymentNotice = "returned" | "cancelled" | "unavailable" | "alreadyPaid" | "expired" | "switchedToCash";

function toPaymentNotice(locale: AppLocale, orderNumber: string, payment: PaymentNotice): never {
  return redirect({ href: { pathname: `/orders/${orderNumber}`, query: { payment } }, locale });
}

/**
 * The order is missing or another customer's; both look the same to the customer (FR-010). The
 * log keeps only the record kind and the session user (specs/020 FR-035).
 */
function orderGone(locale: AppLocale, orderNumber: string, userId: string, step: string): never {
  logCheckoutEvent("owner not found", { userId, kind: "order", reason: `owner.notFound:${step}` });
  return toOrderPage(locale, orderNumber);
}

/** Reads the posted locale and order number, and the session; redirects when either is missing. */
async function paymentFormContext(formData: FormData) {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return null;
  const rawNumber = formData.get("orderNumber");
  const orderNumber = typeof rawNumber === "string" ? parseOrderNumberParam(rawNumber) : null;
  if (!orderNumber) return redirect({ href: "/orders", locale });
  const session = await getSession();
  if (!session) return redirect({ href: loginHref(locale, `/orders/${orderNumber}`, "orders"), locale });
  return { locale, orderNumber, userId: session.user.id };
}

export type RetryPaymentState = { status: "idle" | "error"; nonce?: string };

/**
 * "Try paying again" (specs/015-card-payments FR-012, contracts/payments.md "Server Actions"):
 * starts a new payment session for the customer's own unpaid card order and sends them to it.
 */
export async function retryPaymentAction(_previous: RetryPaymentState, formData: FormData): Promise<RetryPaymentState> {
  const context = await paymentFormContext(formData);
  if (!context) return { status: "error", nonce: randomUUID() };
  const { locale, orderNumber, userId } = context;

  const order = await readOrderForOwner(userId, orderNumber);
  if (!order) return orderGone(locale, orderNumber, userId, "retryPayment");
  const started = await startPaymentAttempt({ orderId: order.id, userId, locale });
  switch (started.result) {
    case "redirect":
      // An outside address: `@/i18n/navigation` only builds the store's own localized paths.
      return redirectOutside(started.url);
    case "alreadyPaid":
      if (started.becamePaid) {
        const paidOrderId = started.orderId;
        after(() => sendOrderConfirmationEmail(paidOrderId));
      }
      return toPaymentNotice(locale, orderNumber, "alreadyPaid");
    case "expired":
      return toPaymentNotice(locale, orderNumber, "expired");
    case "unavailable":
      return toPaymentNotice(locale, orderNumber, "unavailable");
    case "notPayable":
      return toOrderPage(locale, orderNumber);
    case "notFound":
      return orderGone(locale, orderNumber, userId, "retryPayment");
  }
}

export type SwitchToCashState = { status: "idle" | "confirm" | "error"; nonce?: string };

/**
 * "Pay cash on delivery instead", in two steps like cancelling (FR-013, research R11):
 * `intent=review` asks, `intent=confirm` switches, `intent=keep` goes back. The cash order's
 * confirmation email goes out once it is switched (contracts/ui.md "Emails").
 */
export async function switchToCashAction(_previous: SwitchToCashState, formData: FormData): Promise<SwitchToCashState> {
  const intent = formData.get("intent");
  if (intent === "keep") return { status: "idle", nonce: randomUUID() };
  const context = await paymentFormContext(formData);
  if (!context) return { status: "error", nonce: randomUUID() };
  const { locale, orderNumber, userId } = context;
  if (intent !== "confirm") return { status: "confirm", nonce: randomUUID() };

  let result: Awaited<ReturnType<typeof switchToCash>>;
  try {
    result = await switchToCash({ orderNumber, userId });
  } catch (error) {
    logPaymentEvent("payment provider unavailable", { orderNumber, reason: `switchToCash:${describeError(error)}` });
    return { status: "error", nonce: randomUUID() };
  }
  switch (result.result) {
    case "switched": {
      const { orderId } = result;
      after(() => sendOrderConfirmationEmail(orderId));
      return toPaymentNotice(locale, orderNumber, "switchedToCash");
    }
    case "alreadyPaid":
      if (result.becamePaid) {
        const paidOrderId = result.orderId;
        after(() => sendOrderConfirmationEmail(paidOrderId));
      }
      return toPaymentNotice(locale, orderNumber, "alreadyPaid");
    case "expired":
      return toPaymentNotice(locale, orderNumber, "expired");
    case "unavailable":
      return toPaymentNotice(locale, orderNumber, "unavailable");
    case "notPayable":
      return toOrderPage(locale, orderNumber);
    case "notFound":
      return orderGone(locale, orderNumber, userId, "switchToCash");
  }
}
