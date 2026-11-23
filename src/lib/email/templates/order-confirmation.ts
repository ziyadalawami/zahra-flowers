import { formatPlacedDate } from "@/lib/checkout/format";
import type { OrderEmailView } from "@/lib/checkout/order-email-view";
import { getEmailTranslator, isolate, renderEmailLayout, type EmailBlock, type RenderedEmail } from "../render";
import { orderEmailFormat } from "./order-shared";

/**
 * Sent once when an order is placed (specs/014-order-emails FR-001, FR-002, contracts/emails.md
 * "orderConfirmation"). Everything shown is the order's stored copy, in the order's language.
 */
export function buildOrderConfirmationEmail(
  view: OrderEmailView,
  { timeZone, baseUrl }: { timeZone: string; baseUrl: string },
): RenderedEmail {
  const t = getEmailTranslator(view.locale);
  const { format, site, price, orderNumber, deliveryDate, slotText, count } = orderEmailFormat(view, timeZone);
  const total = price(view.totalMinor);
  const separator = view.locale === "ar" ? "، " : ", ";

  const deliveryRows: Extract<EmailBlock, { kind: "details" }>["rows"] = [
    { label: t("orderConfirmation.recipientLabel"), value: view.recipient.name },
    { label: t("orderConfirmation.phoneLabel"), value: { text: view.recipient.phone, ltr: true } },
    {
      label: t("orderConfirmation.addressLabel"),
      value: [view.address.street, view.address.area, view.address.city].join(separator),
    },
    ...(view.address.notes ? [{ label: t("orderConfirmation.notesLabel"), value: view.address.notes }] : []),
    { label: t("orderConfirmation.dateLabel"), value: deliveryDate },
    ...(slotText ? [{ label: t("orderConfirmation.slotLabel"), value: slotText }] : []),
  ];

  const blocks: EmailBlock[] = [
    { kind: "paragraph", text: t("common.greeting", { name: isolate(view.customerName) }) },
    {
      kind: "paragraph",
      text: t("orderConfirmation.intro", {
        orderNumber,
        date: formatPlacedDate(format, view.placedAt, timeZone),
      }),
    },
    { kind: "details", title: t("orderConfirmation.deliveryTitle"), rows: deliveryRows },
    {
      kind: "items",
      title: t("orderConfirmation.itemsTitle"),
      rows: view.items.map((item) => ({
        name: item.name,
        detail: t("orderConfirmation.itemDetail", { quantity: count(item.quantity), price: price(item.unitPriceMinor) }),
        amount: price(item.lineMinor),
      })),
    },
    {
      kind: "totals",
      rows: [
        { label: site("cart.summary.subtotal"), value: price(view.subtotalMinor) },
        // The coupon discount, between the subtotal and the fee (specs/018-discount-coupons FR-016).
        ...(view.discount
          ? [
              {
                label: t("orderConfirmation.discountLabel", { code: isolate(view.discount.code) }),
                value: t("orderConfirmation.discountAmount", { amount: price(view.discount.amountMinor) }),
              },
            ]
          : []),
        {
          label: site("cart.summary.deliveryFee"),
          value: view.deliveryFeeMinor === 0 ? site("cart.summary.freeDelivery") : price(view.deliveryFeeMinor),
        },
        { label: site("cart.summary.total"), value: total },
      ],
    },
    {
      kind: "note",
      title: t("orderConfirmation.paymentTitle"),
      // A card order is emailed once it is paid: nothing is due on delivery (015 research R13).
      text:
        view.payment.method === "CARD" && view.payment.status === "PAID"
          ? t("orderConfirmation.paidOnline")
          : view.totalMinor === 0
            ? site("checkout.payment.nothingDue")
            : view.recipient.isBuyer
            ? site("checkout.payment.buyerPays", { total })
            : site("checkout.payment.recipientPays", { total }),
    },
    ...(view.giftMessage ? [{ kind: "note" as const, title: t("orderConfirmation.giftTitle"), text: view.giftMessage }] : []),
  ];

  return renderEmailLayout({
    locale: view.locale,
    subject: t("orderConfirmation.subject", { orderNumber }),
    preheader: t("orderConfirmation.preheader", { date: deliveryDate, total }),
    heading: t("orderConfirmation.heading"),
    blocks,
    button: { label: t("orderConfirmation.viewOrder"), url: view.orderUrl },
    reason: t("orderConfirmation.reason", { orderNumber, storeName: t("common.storeName") }),
    baseUrl,
  });
}
