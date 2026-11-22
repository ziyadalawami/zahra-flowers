import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { CartCountReset } from "@/components/orders/cart-count-reset";
import { OrderConfirmation } from "@/components/orders/order-confirmation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { getSession } from "@/lib/auth/session";
import type { CancelOrderNotice, PaymentNotice } from "./actions";
import { localizeOrder, localizeOrderTimeline } from "@/lib/checkout/localize-order";
import { formatOrderNumber, parseOrderNumberParam } from "@/lib/checkout/order-rules";
import { sendOrderConfirmationEmail } from "@/lib/checkout/order-email";
import { readOrderForOwner } from "@/lib/checkout/order-store";
import { readOwnReviewStatuses } from "@/lib/reviews/review-store";
import { describeError, logPaymentEvent } from "@/lib/payments/log";
import { cancelOpenAttempt, reconcileOpenAttempt } from "@/lib/payments/payment-store";
import { isPaymentOverdue } from "@/lib/payments/payment-rules";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string; orderNumber: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// One customer's order: read on every request, never cached or indexed
// (specs/007-checkout contracts/routes.md "/orders/{orderNumber}").
export const dynamic = "force-dynamic";

const CANCEL_NOTICES: ReadonlySet<string> = new Set<CancelOrderNotice>(["cancelled", "alreadyCancelled", "notCancellable"]);
const PAYMENT_NOTICES: ReadonlySet<string> = new Set<PaymentNotice>([
  "returned",
  "cancelled",
  "unavailable",
  "alreadyPaid",
  "expired",
  "switchedToCash",
]);

/**
 * Back from the payment page (specs/015-card-payments research R6): ask the provider about the
 * open session, or end it after "Cancel". Never trusts the query itself, and never breaks the page:
 * a provider error leaves the order as it is, and the webhook still arrives.
 */
async function settleReturn(orderId: string, payment: "returned" | "cancelled"): Promise<void> {
  try {
    const { becamePaid } = payment === "returned" ? await reconcileOpenAttempt(orderId) : await cancelOpenAttempt(orderId);
    if (becamePaid) after(() => sendOrderConfirmationEmail(orderId));
  } catch (error) {
    logPaymentEvent("payment provider unavailable", { orderId, reason: `${payment}:${describeError(error)}` });
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { orderNumber } = await params;
  const t = await getTranslations({ locale, namespace: "orders.confirmation" });
  const parsed = parseOrderNumberParam(orderNumber);
  return buildPageMetadata({
    title: t("title", { number: parsed ? formatOrderNumber(parsed) : "" }),
    description: t("description"),
    href: `/orders/${parsed ?? orderNumber}`,
    noIndex: true,
  });
}

export default async function OrderPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const { orderNumber } = await params;
  const parsed = parseOrderNumberParam(orderNumber);
  // Someone else's order, an unknown number and no session all look the same (FR-024).
  if (!parsed) notFound();
  const session = await getSession();
  if (!session) notFound();
  let row = await readOrderForOwner(session.user.id, parsed);
  if (!row) notFound();
  // A lapsed card order is cancelled before it is shown (specs/015-card-payments research R9).
  if (row.paymentMethod === "CARD" && isPaymentOverdue(row, new Date()) && row.status === "PENDING") {
    await sweepOverduePayments("render", { orderId: row.id });
    row = (await readOrderForOwner(session.user.id, parsed)) ?? row;
  }

  const { placed, notice, payment } = await searchParams;
  const paymentNotice = typeof payment === "string" && PAYMENT_NOTICES.has(payment) ? (payment as PaymentNotice) : null;
  if (
    (paymentNotice === "returned" || paymentNotice === "cancelled") &&
    row.paymentMethod === "CARD" &&
    row.paymentStatus !== "PAID"
  ) {
    await settleReturn(row.id, paymentNotice);
    row = (await readOrderForOwner(session.user.id, parsed)) ?? row;
  }
  const justPlaced = placed === "1";
  // Only the known answers to a cancellation (specs/013-order-tracking-cancel contracts/routes-and-actions.md).
  const cancelNotice = typeof notice === "string" && CANCEL_NOTICES.has(notice) ? (notice as CancelOrderNotice) : null;

  // Delivered orders link each line to its review (specs/017-product-reviews research R14).
  const reviewStatuses =
    row.status === "DELIVERED"
      ? await readOwnReviewStatuses(
          session.user.id,
          row.items.flatMap((item) => (item.product ? [item.product.id] : [])),
        )
      : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <CartCountReset placed={justPlaced} />
      <OrderConfirmation
        order={localizeOrder(row, locale)}
        placed={justPlaced}
        timeline={localizeOrderTimeline(row)}
        notice={cancelNotice}
        paymentNotice={paymentNotice}
        reviewStatuses={reviewStatuses}
      />
    </div>
  );
}
