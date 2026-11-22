import type { OrderEmailView } from "@/lib/checkout/order-email-view";
import { formatStatusTime } from "@/lib/checkout/format";
import { orderStatusKey, type OrderStatusValue, type StatusEmailKind } from "@/lib/checkout/order-status";
import { getEmailTranslator, isolate, renderEmailLayout, type EmailBlock, type RenderedEmail } from "../render";
import { orderEmailFormat } from "./order-shared";

export type StatusEmailChange = { kind: StatusEmailKind; to: OrderStatusValue; changedAt: Date };

/**
 * Sent for a saved status change (specs/014-order-emails FR-005–FR-007, contracts/emails.md
 * "orderStatus"). Every email names its new status and the time of the change, so a customer can
 * tell which is the latest. It never names a staff member and has no item list: the button leads
 * to the full order and its timeline.
 */
export function buildOrderStatusEmail(
  view: OrderEmailView,
  change: StatusEmailChange,
  { timeZone, baseUrl }: { timeZone: string; baseUrl: string },
): RenderedEmail {
  const t = getEmailTranslator(view.locale);
  const { format, site, orderNumber, plainOrderNumber, deliveryDate, slotText } = orderEmailFormat(view, timeZone);
  const status = site(`orders.status.${orderStatusKey(change.to)}`);
  const recipient = isolate(view.recipient.name);
  const kind = change.kind;
  const values = { orderNumber, date: deliveryDate, recipient, status };

  const delivered = kind === "outForDelivery" || kind === "delivered";
  const rows: Extract<EmailBlock, { kind: "details" }>["rows"] = [
    { label: t("orderStatus.orderLabel"), value: { text: plainOrderNumber, ltr: true } },
    { label: t("orderStatus.statusLabel"), value: status },
    { label: t("orderStatus.changedAtLabel"), value: formatStatusTime(format, change.changedAt, timeZone) },
    ...(delivered ? [{ label: t("orderStatus.recipientLabel"), value: view.recipient.name }] : []),
    { label: t("orderStatus.dateLabel"), value: deliveryDate },
    ...(slotText ? [{ label: t("orderStatus.slotLabel"), value: slotText }] : []),
    // Card orders say whether the money arrived; cash orders stay as they were (015 research R13).
    ...(view.payment.method === "CARD"
      ? [
          {
            label: t("orderStatus.paymentLabel"),
            value: view.payment.status === "PAID" ? t("orderStatus.paymentPaid") : t("orderStatus.paymentNotReceived"),
          },
        ]
      : []),
  ];
  // A paid order that is cancelled is refunded by hand (specs/015-card-payments FR-018).
  const refund = change.to === "CANCELLED" && view.payment.status === "PAID" && view.payment.method === "CARD";

  const blocks: EmailBlock[] = [
    { kind: "paragraph", text: t("common.greeting", { name: isolate(view.customerName) }) },
    { kind: "paragraph", text: t(`orderStatus.${kind}.body`, values) },
    { kind: "details", rows },
    ...(refund ? [{ kind: "paragraph" as const, text: t("orderStatus.refundNote") }] : []),
    ...(kind === "cancelledByStore"
      ? [{ kind: "paragraph" as const, text: t("orderStatus.contact"), link: { label: t("common.contactUs"), url: `${baseUrl.replace(/\/+$/, "")}/${view.locale}/contact` } }]
      : []),
  ];

  return renderEmailLayout({
    locale: view.locale,
    subject: t(`orderStatus.${kind}.subject`, values),
    preheader: t(`orderStatus.${kind}.preheader`, values),
    heading: t(`orderStatus.${kind}.heading`),
    blocks,
    button: { label: t("orderStatus.viewOrder"), url: view.orderUrl },
    reason: t("orderStatus.reason", { orderNumber, storeName: t("common.storeName") }),
    baseUrl,
  });
}
