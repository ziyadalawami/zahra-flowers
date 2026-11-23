import { getFormatter, getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { PaymentNotice } from "@/app/[locale]/orders/[orderNumber]/actions";
import { formatStatusTime } from "@/lib/checkout/format";
import type { OrderPaymentView } from "@/lib/checkout/localize-order";
import type { OrderStatusValue } from "@/lib/checkout/order-status";
import { env } from "@/lib/env";
import { formatStorePrice } from "@/lib/money";
import { canRetryPayment, minutesLeftToPay } from "@/lib/payments/payment-rules";
import { declineReasonKey } from "@/lib/payments/payment-signal";
import { PaymentStatusBadge } from "./payment-status-badge";
import { RetryPaymentForm, SwitchToCashForm } from "./payment-forms";

/**
 * The Payment section of the customer's order page (specs/015-card-payments contracts/ui.md
 * "Customer order page"): the method, its status, one line saying what is due, and, for an unpaid
 * card order still within its window, "Try paying again" and "Pay cash on delivery instead".
 * Times are computed on the server; there is no live countdown.
 */
export async function OrderPayment({
  orderNumber,
  status,
  payment,
  totalMinor,
  currency,
  recipientIsBuyer,
  notice,
  now = new Date(),
}: {
  orderNumber: string;
  status: OrderStatusValue;
  payment: OrderPaymentView;
  totalMinor: number;
  currency: string;
  recipientIsBuyer: boolean;
  notice: PaymentNotice | null;
  now?: Date;
}) {
  const t = await getTranslations("orders.payment");
  const tCheckout = await getTranslations("checkout.payment");
  const format = await getFormatter();
  const total = formatStorePrice(format, totalMinor, currency);
  // A coupon can bring the total to 0: nothing is due (specs/018-discount-coupons FR-017).
  const cashNote =
    totalMinor === 0
      ? tCheckout("nothingDue")
      : recipientIsBuyer
        ? tCheckout("buyerPays", { total })
        : tCheckout("recipientPays", { total });
  const isCard = payment.method === "CARD";
  const paidCard = isCard && payment.status === "PAID";
  const order = { status, paymentMethod: payment.method, paymentStatus: payment.status, paymentDeadline: payment.deadline };
  const payable = canRetryPayment(order, now);
  // "Check again" while the provider hasn't confirmed a payment the customer just made (research R6).
  const confirming = notice === "returned" && isCard && !paidCard && status === "PENDING";

  let line: string | null;
  if (paidCard && status === "CANCELLED") {
    // Refunds are made by hand (FR-018, FR-022).
    line =
      payment.refundState === "REFUNDED" && payment.refundedAt
        ? t("refundedOn", { date: formatStatusTime(format, payment.refundedAt, env.STORE_TIME_ZONE) })
        : t("refundNote");
  } else if (paidCard) {
    line = t("paidOnline", { date: payment.paidAt ? formatStatusTime(format, payment.paidAt, env.STORE_TIME_ZONE) : "" });
  } else if (isCard) {
    line =
      payable && payment.deadline
        ? t("payWithin", {
            minutes: minutesLeftToPay(payment.deadline, now),
            time: format.dateTime(payment.deadline, { timeStyle: "short", timeZone: env.STORE_TIME_ZONE, numberingSystem: "latn" }),
          })
        : null;
  } else {
    line = cashNote;
  }

  return (
    <section aria-labelledby="order-payment" data-slot="order-payment" className="flex flex-col gap-3">
      <h2 id="order-payment" className="font-display text-2xl text-foreground">
        {t("title")}
      </h2>
      <div className="flex flex-wrap items-center gap-3">
        <p data-slot="payment-method" className="font-medium text-foreground">
          {isCard ? t("method.card") : t("method.cashOnDelivery")}
        </p>
        <PaymentStatusBadge method={payment.method} status={payment.status} />
      </div>
      {line ? (
        <p data-slot="payment-line" className="text-muted-foreground">
          {line}
        </p>
      ) : null}
      {isCard && payment.status === "FAILED" && !confirming ? (
        <p data-slot="payment-decline-reason" className="text-foreground">
          {t(`declineReason.${declineReasonKey(payment.failureCode)}`)}
        </p>
      ) : null}
      {confirming ? (
        <p data-slot="payment-confirming" className="flex flex-wrap gap-x-3 gap-y-1 text-foreground">
          <span>{t("confirming")}</span>
          <Link
            href={{ pathname: `/orders/${orderNumber}`, query: { payment: "returned" } }}
            className="relative font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("checkAgain")}
            <PendingLinkIndicator />
          </Link>
        </p>
      ) : null}
      {payable ? (
        <div data-slot="payment-actions" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
          <RetryPaymentForm orderNumber={orderNumber} />
          <SwitchToCashForm orderNumber={orderNumber} cashNote={cashNote} />
        </div>
      ) : null}
    </section>
  );
}
