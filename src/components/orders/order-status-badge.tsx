import { CircleCheckIcon, CircleXIcon, ClockIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { OrderStatusValue } from "@/lib/checkout/localize-order";
import { cn } from "@/lib/utils";

const STATUS = {
  PENDING: { key: "pending", Icon: ClockIcon, className: "border-warning/40 text-foreground" },
  DELIVERED: { key: "delivered", Icon: CircleCheckIcon, className: "border-success/40 text-success" },
  CANCELLED: { key: "cancelled", Icon: CircleXIcon, className: "border-border text-muted-foreground" },
} as const;

/** An order's status as an icon and a word, never color alone (specs/007-checkout FR-023). */
export async function OrderStatusBadge({ status }: { status: OrderStatusValue }) {
  const t = await getTranslations("orders.status");
  const { key, Icon, className } = STATUS[status];
  return (
    <span
      data-slot="order-status"
      data-status={status}
      className={cn("inline-flex items-center gap-1.5 rounded-sm border bg-card px-2.5 py-1 text-sm font-medium", className)}
    >
      <Icon strokeWidth={1.25} className="size-4" aria-hidden="true" />
      {t(key)}
    </span>
  );
}
