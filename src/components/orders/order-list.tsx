import { getFormatter, getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { env } from "@/lib/env";
import { formatCalendarDate, formatPlacedDate } from "@/lib/checkout/format";
import type { OrderListItem } from "@/lib/checkout/localize-order";
import { DeliverySlotText } from "./delivery-slot-text";
import { OrderStatusBadge } from "./order-status-badge";

/**
 * "My orders", newest first (specs/007-checkout FR-024a, contracts/ui-checkout.md "OrderList").
 * Each card is one link to the order; read-only, with no action buttons.
 */
export async function OrderList({ orders }: { orders: OrderListItem[] }) {
  const t = await getTranslations("orders");
  const format = await getFormatter();
  return (
    <ul aria-label={t("listLabel")} data-slot="order-list" className="flex flex-col gap-4">
      {orders.map((order) => (
        <li key={order.orderNumber}>
          <Card className="relative gap-0 py-0 transition-colors duration-150 hover:border-primary/50 sm:py-0">
            <Link
              href={`/orders/${order.orderNumber}`}
              data-slot="order-card"
              className="relative flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="flex flex-col gap-1">
                <span dir="ltr" className="self-start text-lg font-medium tabular-nums text-foreground">
                  {order.displayNumber}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t("placedOn", { date: formatPlacedDate(format, order.placedAt, env.STORE_TIME_ZONE) })}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t("deliveryOn", { date: formatCalendarDate(format, order.deliveryDate, "medium") })}
                </span>
                <DeliverySlotText slot={order.slot} className="text-sm text-muted-foreground" />
              </span>
              <span className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-2">
                <OrderStatusBadge status={order.status} />
                <Price amountMinor={order.totalMinor} currency={order.currency} className="text-lg text-foreground" />
              </span>
              <PendingLinkIndicator />
            </Link>
          </Card>
        </li>
      ))}
    </ul>
  );
}
