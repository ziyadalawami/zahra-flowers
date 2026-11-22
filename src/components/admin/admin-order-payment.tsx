import { CircleAlertIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { PaymentStatusBadge } from "@/components/orders/payment-status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { formatStatusTime } from "@/lib/checkout/format";
import type { OrderPaymentView } from "@/lib/checkout/localize-order";
import { env } from "@/lib/env";
import { formatStorePrice } from "@/lib/money";
import type { PaymentAttemptStatusValue } from "@/lib/payments/payment-rules";
import { MarkRefundedForm } from "./mark-refunded-form";

export type AdminPaymentAttempt = {
  id: string;
  createdAt: Date;
  status: PaymentAttemptStatusValue;
  failureCode: string | null;
  amountMinor: number;
  currency: string;
};

const ATTEMPT_KEYS = {
  OPEN: "open",
  SUCCEEDED: "succeeded",
  FAILED: "failed",
  EXPIRED: "expired",
  CANCELLED: "cancelled",
} as const satisfies Record<PaymentAttemptStatusValue, string>;

/**
 * The admin order page's payment panel (specs/015-card-payments FR-021–FR-023, contracts/ui.md
 * "Admin"): method, status, paid time and reference, the deadline while unpaid, the attempts, an
 * amount mismatch, and a refund still owed with "Mark as refunded".
 */
export async function AdminOrderPayment({
  orderId,
  orderNumber,
  payment,
  attempts,
  totalMinor,
  currency,
}: {
  orderId: string;
  orderNumber: string;
  payment: OrderPaymentView;
  attempts: readonly AdminPaymentAttempt[];
  totalMinor: number;
  currency: string;
}) {
  const t = await getTranslations("admin.orders.payment");
  const format = await getFormatter();
  const time = (at: Date) => formatStatusTime(format, at, env.STORE_TIME_ZONE);
  // Money was taken, but not the stored total: the order was left unpaid (contracts/payments.md).
  const amountMismatch = payment.status !== "PAID" && attempts.some((attempt) => attempt.status === "SUCCEEDED");

  return (
    <section
      aria-labelledby="admin-order-payment"
      data-slot="admin-order-payment-panel"
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <h2 id="admin-order-payment" className="font-display text-2xl text-foreground">
        {t("title")}
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">{t("methodLabel")}</dt>
        <dd className="text-foreground">{payment.method === "CARD" ? t("method.card") : t("method.cashOnDelivery")}</dd>
        <dt className="text-muted-foreground">{t("statusLabel")}</dt>
        <dd>
          <PaymentStatusBadge method={payment.method} status={payment.status} />
        </dd>
        {payment.paidAt ? (
          <>
            <dt className="text-muted-foreground">{t("paidAt")}</dt>
            <dd className="text-foreground">{time(payment.paidAt)}</dd>
          </>
        ) : null}
        {payment.reference ? (
          <>
            <dt className="text-muted-foreground">{t("reference")}</dt>
            <dd data-slot="payment-reference" className="break-all font-mono text-foreground select-all">
              <bdi dir="ltr">{payment.reference}</bdi>
            </dd>
          </>
        ) : null}
        {payment.deadline && payment.status !== "PAID" ? (
          <>
            <dt className="text-muted-foreground">{t("deadline")}</dt>
            <dd className="text-foreground">{time(payment.deadline)}</dd>
          </>
        ) : null}
      </dl>

      {amountMismatch ? (
        <Alert variant="destructive" data-slot="payment-amount-mismatch">
          <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
          <AlertDescription>{t("amountMismatch")}</AlertDescription>
        </Alert>
      ) : null}

      {payment.refundState === "NEEDED" ? (
        <div className="flex flex-col gap-3">
          <Alert variant="warning" data-slot="payment-refund-needed">
            <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
            <AlertDescription>{t("refundNeededAlert")}</AlertDescription>
          </Alert>
          <MarkRefundedForm orderId={orderId} orderNumber={orderNumber} total={formatStorePrice(format, totalMinor, currency)} />
        </div>
      ) : null}
      {payment.refundState === "REFUNDED" && payment.refundedAt ? (
        <p data-slot="payment-refunded" className="text-foreground">
          {t("refundedOn", { date: time(payment.refundedAt) })}
        </p>
      ) : null}

      {attempts.length > 0 ? (
        <div className="overflow-x-auto">
          <table data-slot="payment-attempts" className="w-full text-start text-sm">
            <caption className="mb-2 text-start font-medium text-foreground">{t("attempts.title")}</caption>
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pe-4 text-start font-normal">
                  {t("attempts.started")}
                </th>
                <th scope="col" className="py-2 pe-4 text-start font-normal">
                  {t("attempts.outcome")}
                </th>
                <th scope="col" className="py-2 pe-4 text-start font-normal">
                  {t("attempts.amount")}
                </th>
                <th scope="col" className="py-2 text-start font-normal">
                  {t("attempts.declineCode")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {attempts.map((attempt) => (
                <tr key={attempt.id} data-status={attempt.status}>
                  <td className="py-2 pe-4 text-foreground">{time(attempt.createdAt)}</td>
                  <td className="py-2 pe-4 text-foreground">{t(`attempts.status.${ATTEMPT_KEYS[attempt.status]}`)}</td>
                  <td className="py-2 pe-4 text-foreground">
                    <Price amountMinor={attempt.amountMinor} currency={attempt.currency} />
                  </td>
                  <td className="py-2 font-mono text-muted-foreground">
                    {attempt.failureCode ? <bdi dir="ltr">{attempt.failureCode}</bdi> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
