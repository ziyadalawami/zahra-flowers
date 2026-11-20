import Image from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import { formatStorePrice, Price } from "@/components/catalog/price";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { DeliveryCharges } from "@/components/checkout/delivery-charges";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { formatCalendarDate } from "@/lib/checkout/format";
import type { OrderView } from "@/lib/checkout/localize-order";
import { DeliverySlotText } from "./delivery-slot-text";
import { OrderStatusBadge } from "./order-status-badge";

/**
 * One order, read-only (specs/007-checkout FR-022–FR-024, contracts/ui-checkout.md
 * "OrderConfirmation"). Names and prices are the copies saved with the order, so later catalog
 * changes never alter it (FR-027).
 */
export async function OrderConfirmation({ order, placed }: { order: OrderView; placed: boolean }) {
  const t = await getTranslations("orders.confirmation");
  const tLine = await getTranslations("orders.line");
  const tPayment = await getTranslations("checkout.payment");
  const tSummary = await getTranslations("checkout.summary");
  const format = await getFormatter();
  const total = formatStorePrice(format, order.totalMinor, order.currency);

  return (
    <div data-slot="order-confirmation" className="flex max-w-3xl flex-col gap-10">
      <header className="flex flex-col gap-4">
        <h1 className="text-4xl leading-tight text-foreground sm:text-5xl">
          {placed ? t("placedTitle") : t("title", { number: order.displayNumber })}
        </h1>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <dt className="label-caps text-muted-foreground">{t("number")}</dt>
            <dd data-slot="order-number" dir="ltr" className="self-start text-2xl font-medium tabular-nums text-foreground">
              {order.displayNumber}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="label-caps text-muted-foreground">{t("status")}</dt>
            <dd>
              <OrderStatusBadge status={order.status} />
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="label-caps text-muted-foreground">{t("deliveryDate")}</dt>
            <dd data-slot="order-delivery-date" className="flex flex-col text-foreground">
              <span>{formatCalendarDate(format, order.deliveryDate)}</span>
              <DeliverySlotText slot={order.slot} />
            </dd>
          </div>
        </dl>
        {placed ? <p className="text-muted-foreground">{t("numberHint")}</p> : null}
      </header>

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
              </div>
              <Price amountMinor={line.lineTotalMinor} currency={order.currency} className="text-foreground" />
            </li>
          ))}
        </ul>
        {/* The stored amounts, never recalculated (012 FR-013, FR-015). */}
        <DeliveryCharges totals={order} currency={order.currency} totalSlot="order-total" />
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

      <section aria-labelledby="order-payment" className="flex flex-col gap-2">
        <h2 id="order-payment" className="font-display text-2xl text-foreground">
          {t("payment")}
        </h2>
        <p className="font-medium text-foreground">{tSummary("cashOnDelivery")}</p>
        <p className="text-muted-foreground">
          {order.recipientIsBuyer ? tPayment("buyerPays", { total }) : tPayment("recipientPays", { total })}
        </p>
      </section>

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
