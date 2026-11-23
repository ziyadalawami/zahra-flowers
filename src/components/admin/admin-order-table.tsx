import { getFormatter, getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { DeliverySlotText } from "@/components/orders/delivery-slot-text";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { PaymentStatusBadge } from "@/components/orders/payment-status-badge";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import type { AdminOrderRow } from "@/lib/admin/order-admin-store";
import { utcDateToIsoDate } from "@/lib/checkout/delivery-date";
import { formatCalendarDate, formatPlacedDate } from "@/lib/checkout/format";
import { orderDiscount, orderSlot } from "@/lib/checkout/localize-order";
import { CouponLine } from "@/components/orders/coupon-line";
import { formatOrderNumber } from "@/lib/checkout/order-rules";
import { env } from "@/lib/env";

type AdminOrderTableProps = {
  rows: readonly AdminOrderRow[];
  /** True when a status filter or search is active, for the empty message. */
  filtered: boolean;
};

/**
 * The order list (specs/008-admin-panel FR-018, contracts/ui-admin.md): a table on wide screens,
 * stacked cards on phones. Every row links to the order's page.
 */
export async function AdminOrderTable({ rows, filtered }: AdminOrderTableProps) {
  const t = await getTranslations("admin.orders");
  const format = await getFormatter();

  if (rows.length === 0) {
    return (
      <p role="status" className="rounded-lg border border-border bg-card p-6 text-muted-foreground">
        {filtered ? t("emptyFiltered") : t("empty")}
      </p>
    );
  }

  const items = rows.map((row) => ({
    ...row,
    displayNumber: formatOrderNumber(row.orderNumber),
    placed: formatPlacedDate(format, row.placedAt, env.STORE_TIME_ZONE),
    delivery: formatCalendarDate(format, utcDateToIsoDate(row.deliveryDate), "medium"),
    slot: orderSlot(row),
    discount: orderDiscount(row),
  }));

  // The method, its status and a refund still owed (specs/015-card-payments FR-021, FR-022).
  const payment = (item: (typeof items)[number]) => (
    <span data-slot="admin-order-payment" className="flex flex-wrap items-center gap-2">
      <span className="text-foreground">{item.paymentMethod === "CARD" ? t("payment.method.card") : t("payment.method.cashOnDelivery")}</span>
      <PaymentStatusBadge method={item.paymentMethod} status={item.paymentStatus} />
      {item.refundState === "NEEDED" ? (
        <Badge variant="destructive-outline" data-slot="refund-needed">
          {t("payment.refundNeeded")}
        </Badge>
      ) : null}
    </span>
  );

  const numberLink = (item: (typeof items)[number]) => (
    <Link
      href={`/admin/orders/${item.orderNumber}`}
      className="relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
    >
      <bdi dir="ltr" className="tabular-nums">
        {item.displayNumber}
      </bdi>
      <PendingLinkIndicator />
    </Link>
  );

  return (
    <div data-slot="admin-order-list">
      {/* Phones: cards. */}
      <ul aria-label={t("listLabel")} className="flex flex-col gap-3 md:hidden">
        {items.map((item) => (
          <li
            key={item.id}
            data-slot="admin-order-row"
            data-order-number={item.orderNumber}
            className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              {numberLink(item)}
              <OrderStatusBadge status={item.status} />
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{t("columns.recipient")}</dt>
              <dd className="break-words text-foreground">
                <bdi>{item.recipientName}</bdi>
              </dd>
              <dt className="text-muted-foreground">{t("columns.placed")}</dt>
              <dd className="text-foreground">{item.placed}</dd>
              <dt className="text-muted-foreground">{t("columns.delivery")}</dt>
              <dd className="flex flex-col text-foreground">
                <span>{item.delivery}</span>
                <DeliverySlotText slot={item.slot} className="text-muted-foreground" />
              </dd>
              <dt className="text-muted-foreground">{t("columns.total")}</dt>
              <dd className="flex flex-col text-foreground">
                <Price amountMinor={item.totalMinor} currency={item.currency} />
                <CouponLine discount={item.discount} currency={item.currency} />
              </dd>
              <dt className="text-muted-foreground">{t("columns.payment")}</dt>
              <dd>{payment(item)}</dd>
            </dl>
          </li>
        ))}
      </ul>

      {/* Wide screens: a table. */}
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
        <table className="w-full text-start text-sm">
          <caption className="sr-only">{t("listLabel")}</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              {(["number", "placed", "delivery", "recipient", "total", "payment", "status"] as const).map((column) => (
                <th key={column} scope="col" className="label-caps px-4 py-3 text-start font-normal">
                  {t(`columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((item) => (
              <tr key={item.id} data-slot="admin-order-row" data-order-number={item.orderNumber}>
                <td className="px-4 py-1">{numberLink(item)}</td>
                <td className="px-4 py-3 text-foreground">{item.placed}</td>
                <td className="px-4 py-3 text-foreground">
                  <span className="flex flex-col">
                    <span>{item.delivery}</span>
                    <DeliverySlotText slot={item.slot} className="text-sm text-muted-foreground" />
                  </span>
                </td>
                <td className="max-w-56 px-4 py-3 break-words text-foreground">
                  <bdi>{item.recipientName}</bdi>
                </td>
                <td className="px-4 py-3 text-foreground">
                  <span className="flex flex-col">
                    <Price amountMinor={item.totalMinor} currency={item.currency} />
                    <CouponLine discount={item.discount} currency={item.currency} />
                  </span>
                </td>
                <td className="px-4 py-3">{payment(item)}</td>
                <td className="px-4 py-3">
                  <OrderStatusBadge status={item.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
