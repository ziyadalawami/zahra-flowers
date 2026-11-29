import Image from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { formatStorePrice } from "@/lib/money";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { DeliveryCharges } from "@/components/checkout/delivery-charges";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { CancelOrderNotice, PaymentNotice } from "@/app/[locale]/orders/[orderNumber]/actions";
import type { SlotParam } from "@/lib/checkout/delivery-slots";
import { formatDeliveryDate, formatSlotRange } from "@/lib/locale-format";
import type { OrderView } from "@/lib/checkout/localize-order";
import { canCustomerCancel, orderStatusKey, type OrderTimeline as OrderTimelineView } from "@/lib/checkout/order-status";
import { CancelOrderForm } from "./cancel-order-form";
import { DeliverySlotText } from "./delivery-slot-text";
import { OrderPayment } from "./order-payment";
import { OrderStatusBadge } from "./order-status-badge";
import { OrderTimeline } from "./order-timeline";
import { OrderLineReviewLink } from "@/components/reviews/order-line-review-link";
import type { ReviewStatusValue } from "@/lib/reviews/review-status";

/**
 * One order, read-only (specs/007-checkout FR-022–FR-024, contracts/ui-checkout.md
 * "OrderConfirmation"). Names and prices are the copies saved with the order, so later catalog
 * changes never alter it (FR-027).
 */
export async function OrderConfirmation({
  order,
  placed,
  timeline,
  notice,
  paymentNotice = null,
  reviewStatuses = null,
}: {
  order: OrderView;
  placed: boolean;
  /** The customer's status timeline (specs/013-order-tracking-cancel FR-006). */
  timeline: OrderTimelineView;
  /** The answer to a cancellation, from `?notice=` (contracts/routes-and-actions.md). */
  notice: CancelOrderNotice | null;
  /** The answer from the payment page or a payment action, from `?payment=` (015 contracts/payments.md). */
  paymentNotice?: PaymentNotice | null;
  /**
   * Delivered orders only: the customer's review status per product id, for the review links
   * (specs/017-product-reviews FR-025); null hides them.
   */
  reviewStatuses?: ReadonlyMap<string, ReviewStatusValue> | null;
}) {
  const t = await getTranslations("orders.confirmation");
  const tCancel = await getTranslations("orders.cancel");
  const tNotice = await getTranslations("orders.notice");
  const tStatus = await getTranslations("orders.status");
  const tDelivery = await getTranslations("delivery");
  const tLine = await getTranslations("orders.line");
  const tPaymentNotice = await getTranslations("orders.payment.notice");
  const format = await getFormatter();
  const total = formatStorePrice(format, order.totalMinor, order.currency);
  const slotText = order.slot
    ? tDelivery("slotWithTime", {
        name: tDelivery(`slots.${order.slot.key.toLowerCase() as SlotParam}`),
        range: tDelivery("timeRange", formatSlotRange(format, order.slot.startMinute, order.slot.endMinute)),
      })
    : null;
  const tooLate =
    order.status === "PREPARING" ? tCancel("tooLatePreparing") : order.status === "OUT_FOR_DELIVERY" ? tCancel("tooLateOnTheWay") : null;

  // `returned` speaks only once the payment is confirmed; until then OrderPayment says "confirming".
  const paidNow = order.payment.status === "PAID";
  const paymentNoticeText =
    paymentNotice === null || (paymentNotice === "returned" && !paidNow)
      ? null
      : paymentNotice === "returned"
        ? tPaymentNotice("returnedPaid")
        : paymentNotice === "switchedToCash"
          ? tPaymentNotice("switchedToCash", { total })
          : tPaymentNotice(paymentNotice);
  const paymentNoticeVariant =
    paymentNotice === "returned" || paymentNotice === "switchedToCash" || paymentNotice === "alreadyPaid"
      ? "success"
      : paymentNotice === "expired"
        ? "default"
        : "warning";

  return (
    <div
      data-slot="order-confirmation"
      data-placed={placed ? "" : undefined}
      className="flex max-w-3xl flex-col gap-10"
    >
      {notice ? (
        <Alert
          role="status"
          data-slot="order-notice"
          data-notice={notice}
          variant={notice === "cancelled" ? "success" : notice === "notCancellable" ? "warning" : "default"}
        >
          <AlertDescription className="text-foreground">
            {notice === "notCancellable"
              ? tNotice("notCancellable", { status: tStatus(orderStatusKey(order.status)) })
              : tNotice(notice)}
          </AlertDescription>
        </Alert>
      ) : null}
      {paymentNoticeText ? (
        <Alert
          role="status"
          data-slot="payment-notice"
          data-notice={paymentNotice}
          variant={paymentNoticeVariant}
        >
          <AlertDescription className="text-foreground">{paymentNoticeText}</AlertDescription>
        </Alert>
      ) : null}
      <header className="flex flex-col gap-4">
        <h1 className="text-4xl leading-tight text-foreground sm:text-5xl">
          {placed ? t("placedTitle") : t("title", { number: order.displayNumber })}
        </h1>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <dt className="label-text text-muted-foreground">{t("number")}</dt>
            <dd data-slot="order-number" dir="ltr" className="self-start text-2xl font-medium tabular-nums text-foreground">
              {order.displayNumber}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="label-text text-muted-foreground">{t("status")}</dt>
            <dd>
              <OrderStatusBadge status={order.status} />
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="label-text text-muted-foreground">{t("deliveryDate")}</dt>
            <dd data-slot="order-delivery-date" className="flex flex-col text-foreground">
              <span>{formatDeliveryDate(format, order.deliveryDate)}</span>
              <DeliverySlotText slot={order.slot} />
            </dd>
          </div>
        </dl>
        {placed ? <p className="text-muted-foreground">{t("numberHint")}</p> : null}
      </header>

      <OrderTimeline timeline={timeline} placed={placed} />

      {canCustomerCancel(order.status) ? (
        <CancelOrderForm
          orderNumber={order.orderNumber}
          displayNumber={order.displayNumber}
          deliveryDate={formatDeliveryDate(format, order.deliveryDate)}
          slot={slotText}
          paid={order.payment.method === "CARD" && order.payment.status === "PAID"}
        />
      ) : null}
      {tooLate ? (
        <p data-slot="order-cancel-too-late" className="text-muted-foreground">
          {tooLate}{" "}
          <Link href="/contact" className="font-medium text-foreground underline underline-offset-4">
            {tCancel("contactLink")}
          </Link>
        </p>
      ) : null}

      <section aria-labelledby="order-products" className="flex flex-col gap-4">
        <h2 id="order-products" className="font-display text-2xl text-foreground">
          {t("products")}
        </h2>
        <ul className="flex flex-col divide-y divide-border">
          {order.lines.map((line, index) => (
            <li key={index} data-slot="order-line" className="flex items-center gap-4 py-3">
              {line.mainImage ? (
                <div className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-sm bg-muted">
                  <Image src={line.mainImage.path} alt={line.mainImage.alt} fill sizes="56px" className="object-cover" />
                </div>
              ) : null}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-medium text-foreground">{line.name}</span>
                <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                  <span>{tLine("quantity", { count: line.quantity })}</span>
                  <Price amountMinor={line.unitPriceMinor} currency={order.currency} />
                </span>
                {reviewStatuses && line.product ? (
                  <OrderLineReviewLink
                    productSlug={line.product.slug}
                    productName={line.name}
                    status={reviewStatuses.get(line.product.id) ?? null}
                  />
                ) : null}
              </div>
              <Price amountMinor={line.lineTotalMinor} currency={order.currency} className="text-foreground" />
            </li>
          ))}
        </ul>
        {/* The stored amounts, never recalculated (012 FR-013, FR-015). */}
        <DeliveryCharges totals={order} discount={order.discount} currency={order.currency} totalSlot="order-total" />
      </section>

      <section aria-labelledby="order-deliver-to" className="flex flex-col gap-2">
        <h2 id="order-deliver-to" className="font-display text-2xl text-foreground">
          {t("deliverTo")}
        </h2>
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
      </section>

      <section aria-labelledby="order-gift" className="flex flex-col gap-2">
        <h2 id="order-gift" className="font-display text-2xl text-foreground">
          {t("giftMessage")}
        </h2>
        {order.giftMessage ? (
          <p dir="auto" className="whitespace-pre-line text-foreground">
            {order.giftMessage}
          </p>
        ) : (
          <p className="text-muted-foreground">{t("noGiftMessage")}</p>
        )}
      </section>

      {/* The cash sentence only for cash orders; a paid card order owes nothing (015 FR-010). */}
      <OrderPayment
        orderNumber={order.orderNumber}
        status={order.status}
        payment={order.payment}
        totalMinor={order.totalMinor}
        currency={order.currency}
        recipientIsBuyer={order.recipientIsBuyer}
        notice={paymentNotice}
      />

      <div className="flex flex-wrap gap-4">
        <Button asChild>
          <Link href="/shop" className="relative">
            {t("backToShop")}
            <PendingLinkIndicator />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/orders" className="relative">
            {t("myOrders")}
            <PendingLinkIndicator />
          </Link>
        </Button>
      </div>
    </div>
  );
}
