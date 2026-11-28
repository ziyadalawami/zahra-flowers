import Image from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Price } from "@/components/catalog/price";
import { DeliveryCharges } from "@/components/checkout/delivery-charges";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { DeliverySlotText } from "@/components/orders/delivery-slot-text";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { orderStatusKey, type OrderStatusValue } from "@/lib/checkout/order-status";
import { formatDate, formatDateTime, formatDeliveryDate } from "@/lib/locale-format";
import type { OrderView } from "@/lib/checkout/localize-order";
import { Link } from "@/i18n/navigation";
import { env } from "@/lib/env";
import { AdminOrderPayment, type AdminPaymentAttempt } from "./admin-order-payment";

type HistoryEntry = {
  id: string;
  fromStatus: OrderStatusValue;
  toStatus: OrderStatusValue;
  changedAt: Date;
  /** STAFF changes show the admin's name; CUSTOMER ones "by the customer" (specs/013 FR-011);
   *  SYSTEM ones "automatically: not paid in time" (specs/015-card-payments). */
  actor: "STAFF" | "CUSTOMER" | "SYSTEM";
  adminName: string | null;
};

type AdminOrderDetailProps = {
  orderId: string;
  order: OrderView;
  /** Every payment attempt, newest first (specs/015-card-payments FR-023). */
  attempts: readonly AdminPaymentAttempt[];
  customer: { id: string; name: string; email: string };
  history: readonly HistoryEntry[];
};

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:p-6">
      <h2 id={id} className="font-display text-2xl text-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Everything stored with an order, the account that placed it and its status history
 * (specs/008-admin-panel FR-019, FR-022, US2-4, US2-7). Names and prices are the copies saved
 * when it was ordered, so a deleted or edited product never changes them (007 FR-027).
 * Read-only: order contents can't be edited (FR-021).
 */
export async function AdminOrderDetail({ orderId, order, attempts, customer, history }: AdminOrderDetailProps) {
  const t = await getTranslations("admin.orders");
  const tOrder = await getTranslations("orders.confirmation");
  const tLine = await getTranslations("orders.line");
  const format = await getFormatter();
  const statusName = (status: OrderStatusValue) => t(`status.${orderStatusKey(status)}`);

  return (
    <div data-slot="admin-order-detail" className="flex flex-col gap-6">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1">
          <dt className="label-text text-muted-foreground">{tOrder("number")}</dt>
          <dd dir="ltr" className="self-start text-2xl font-medium tabular-nums text-foreground">
            {order.displayNumber}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="label-text text-muted-foreground">{tOrder("status")}</dt>
          <dd data-slot="admin-order-status">
            <OrderStatusBadge status={order.status} />
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="label-text text-muted-foreground">{t("detail.placedAt")}</dt>
          <dd className="text-foreground">{formatDate(format, order.placedAt, env.STORE_TIME_ZONE)}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="label-text text-muted-foreground">{tOrder("deliveryDate")}</dt>
          <dd data-slot="order-delivery-date" className="flex flex-col text-foreground">
            <span>{formatDeliveryDate(format, order.deliveryDate)}</span>
            <DeliverySlotText slot={order.slot} />
          </dd>
        </div>
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section id="admin-order-products" title={tOrder("products")}>
          <ul className="flex flex-col divide-y divide-border">
            {order.lines.map((line, index) => (
              <li key={index} data-slot="order-line" className="flex items-center gap-4 py-3">
                {line.mainImage ? (
                  <div className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-sm bg-muted">
                    <Image src={line.mainImage.path} alt={line.mainImage.alt} fill sizes="56px" className="object-cover" />
                  </div>
                ) : null}
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium break-words text-foreground">{line.name}</span>
                  <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                    <span>{tLine("quantity", { count: line.quantity })}</span>
                    <Price amountMinor={line.unitPriceMinor} currency={order.currency} />
                  </span>
                </div>
                <Price amountMinor={line.lineTotalMinor} currency={order.currency} className="text-foreground" />
              </li>
            ))}
          </ul>
          <DeliveryCharges totals={order} discount={order.discount} currency={order.currency} totalSlot="order-total" />
        </Section>

        <div className="flex flex-col gap-6">
          <AdminOrderPayment
            orderId={orderId}
            orderNumber={order.orderNumber}
            payment={order.payment}
            attempts={attempts}
            totalMinor={order.totalMinor}
            currency={order.currency}
          />
          <Section id="admin-order-deliver-to" title={tOrder("deliverTo")}>
            <address className="flex flex-col gap-1 not-italic text-foreground">
              <span className="font-medium">
                <bdi>{order.recipientName}</bdi>
              </span>
              <span className="tabular-nums">
                <bdi dir="ltr">{order.recipientPhone}</bdi>
              </span>
              <span><bdi>{order.address.street}</bdi></span>
              <span><bdi>{order.address.area}</bdi></span>
              <span><bdi>{order.address.city}</bdi></span>
              {order.address.notes ? (
                <span className="whitespace-pre-line text-muted-foreground">
                  <bdi>{order.address.notes}</bdi>
                </span>
              ) : null}
            </address>
          </Section>

          <Section id="admin-order-gift" title={tOrder("giftMessage")}>
            {order.giftMessage ? (
              <p dir="auto" className="whitespace-pre-line text-foreground">
                {order.giftMessage}
              </p>
            ) : (
              <p className="text-muted-foreground">{tOrder("noGiftMessage")}</p>
            )}
          </Section>

          <Section id="admin-order-customer" title={t("detail.customer")}>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">{t("detail.customerName")}</dt>
              <dd className="break-words text-foreground">
                {/* The account's customer page (specs/019-admin-customers-formatting FR-013). */}
                <Link
                  href={`/admin/customers/${customer.id}`}
                  aria-label={t("detail.viewCustomer", { name: customer.name })}
                  className="relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                >
                  <bdi>{customer.name}</bdi>
                  <PendingLinkIndicator />
                </Link>
              </dd>
              <dt className="text-muted-foreground">{t("detail.customerEmail")}</dt>
              <dd dir="ltr" className="text-start break-all text-foreground">
                {customer.email}
              </dd>
            </dl>
          </Section>
        </div>
      </div>

      <Section id="admin-order-history" title={t("detail.history")}>
        {history.length === 0 ? (
          <p className="text-muted-foreground">{t("detail.historyEmpty")}</p>
        ) : (
          <ol data-slot="admin-order-history" className="flex flex-col divide-y divide-border">
            {history.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
                <time dateTime={entry.changedAt.toISOString()} className="text-sm text-muted-foreground tabular-nums">
                  {formatDateTime(format, entry.changedAt, env.STORE_TIME_ZONE)}
                </time>
                <span className="font-medium text-foreground">
                  {t("detail.historyEntry", { from: statusName(entry.fromStatus), to: statusName(entry.toStatus) })}
                </span>
                <span className="text-sm text-muted-foreground">
                  {entry.actor === "CUSTOMER"
                    ? t("detail.changedByCustomer")
                    : entry.actor === "SYSTEM"
                      ? t("detail.changedBySystem")
                      : entry.adminName
                      ? t("detail.changedBy", { name: entry.adminName })
                      : t("detail.changedByUnknown")}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  );
}
