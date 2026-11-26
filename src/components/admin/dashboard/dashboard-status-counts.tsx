import { ArrowRightIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { StatusCount } from "@/lib/admin/dashboard-rules";
import { formatCount } from "@/lib/locale-format";

/**
 * Orders placed in the period, per status (specs/022-admin-dashboard FR-015, contracts/ui.md
 * "DashboardStatusCounts"). All five rows always show, so five zeros are this section's empty
 * state (FR-019). Each row opens the order list filtered by its status; the link's name is what it
 * shows, the status and its count (axe label-content-name-mismatch).
 */
export async function DashboardStatusCounts({ counts }: { counts: StatusCount[] }) {
  const t = await getTranslations("admin.dashboard.statusCounts");
  const format = await getFormatter();

  return (
    <Card data-slot="dashboard-status-counts" className="h-full gap-5">
      <CardHeader>
        <h2 className="font-display text-2xl leading-snug break-words">{t("title")}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("note")}</p>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col">
          {counts.map(({ status, orders }) => (
            <li
              key={status}
              data-slot="dashboard-status-count"
              data-status={status}
              className="border-t border-border first:border-t-0"
            >
              <Link
                href={{ pathname: "/admin/orders", query: { status } }}
                className="group relative flex min-h-12 items-center gap-3 py-2 transition-colors duration-150"
              >
                <OrderStatusBadge status={status} />
                <span
                  data-slot="dashboard-status-orders"
                  className="ms-auto font-display text-2xl leading-none text-foreground tabular-nums"
                >
                  {formatCount(format, orders)}
                </span>
                <ArrowRightIcon
                  aria-hidden="true"
                  strokeWidth={1.25}
                  className="size-4 shrink-0 text-muted-foreground transition-[translate,color] duration-200 group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:group-hover:translate-x-0 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
                />
                <PendingLinkIndicator />
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
