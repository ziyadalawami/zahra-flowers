import { CircleCheckIcon, CircleXIcon, ClockIcon, ScissorsIcon, TruckIcon, type LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { orderStatusKey, type OrderStatusValue } from "@/lib/checkout/order-status";
import { cn } from "@/lib/utils";

// specs/013-order-tracking-cancel contracts/ui-order-tracking.md "OrderStatusBadge".
const STATUS: Record<OrderStatusValue, { Icon: LucideIcon; className: string }> = {
  PENDING: { Icon: ClockIcon, className: "border-warning/40 text-foreground" },
  PREPARING: { Icon: ScissorsIcon, className: "border-accent/50 text-foreground" },
  OUT_FOR_DELIVERY: { Icon: TruckIcon, className: "border-leaf/50 text-foreground" },
  DELIVERED: { Icon: CircleCheckIcon, className: "border-success/40 text-success" },
  CANCELLED: { Icon: CircleXIcon, className: "border-border text-muted-foreground" },
};

/** An order's status as an icon and a word, never color alone (specs/007-checkout FR-023). */
export async function OrderStatusBadge({ status }: { status: OrderStatusValue }) {
  const t = await getTranslations("orders.status");
  const { Icon, className } = STATUS[status];
  return (
    <span
      data-slot="order-status"
      data-status={status}
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm border bg-card px-2.5 py-1 text-sm font-medium", className)}
    >
      <Icon strokeWidth={1.25} className="size-4" aria-hidden="true" />
      {t(orderStatusKey(status))}
    </span>
  );
}
