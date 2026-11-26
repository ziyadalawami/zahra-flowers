import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { StockAlerts } from "@/lib/admin/dashboard-store";

const TOTAL_LINK_CLASSES =
  "relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline";

/**
 * Stock that needs attention right now, whatever the period (specs/022-admin-dashboard FR-016,
 * contracts/ui.md "DashboardStockAlerts"). It replaces the overview's stock panel
 * (specs/011-product-inventory FR-021) and keeps its two totals and their test hooks
 * (`admin-stock-panel`, `admin-stock-out`, `admin-stock-low`). Those totals are also the links to the
 * full lists when there are more than the 10 rows shown: the product list filters one level at a time.
 */
export async function DashboardStockAlerts({ alerts, outOfStock, lowStock }: StockAlerts) {
  const t = await getTranslations("admin.dashboard.stock");
  const tTotals = await getTranslations("admin.home.stock");
  const tLevel = await getTranslations("admin.products.stock");
  const hasAlerts = outOfStock + lowStock > 0;

  return (
    <Card data-slot="admin-stock-panel" className="gap-5">
      <CardHeader>
        <h2 className="font-display text-2xl leading-snug break-words">{t("title")}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("note")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {hasAlerts ? (
          <>
            <ul className="flex flex-col gap-x-6 sm:flex-row sm:flex-wrap">
              <li>
                <Link href="/admin/products?stock=out" data-slot="admin-stock-out" className={TOTAL_LINK_CLASSES}>
                  {tTotals("outOfStock", { count: outOfStock })}
                  <PendingLinkIndicator />
                </Link>
              </li>
              <li>
                <Link href="/admin/products?stock=low" data-slot="admin-stock-low" className={TOTAL_LINK_CLASSES}>
                  {tTotals("lowStock", { count: lowStock })}
                  <PendingLinkIndicator />
                </Link>
              </li>
            </ul>
            <ul className="grid gap-x-8 md:grid-cols-2">
              {alerts.map((alert) => (
                <li
                  key={alert.productId}
                  data-slot="dashboard-stock-alert"
                  data-product-id={alert.productId}
                  className="border-t border-border"
                >
                  <Link
                    href={`/admin/products/${alert.productId}`}
                    className="group relative flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 py-2"
                  >
                    {/* At least 10rem for the name; on a narrow phone the count and badge wrap below it together (T037). */}
                    <span className="min-w-40 flex-1 break-words text-foreground underline-offset-4 transition-colors duration-150 group-hover:text-primary group-hover:underline">
                      {alert.name}
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {t("stockCount", { count: alert.stock })}
                      </span>
                      {alert.stock === 0 ? (
                        <Badge variant="destructive-outline">{tLevel("levelOut")}</Badge>
                      ) : (
                        <Badge variant="warning">{tLevel("levelLow")}</Badge>
                      )}
                    </span>
                    <PendingLinkIndicator />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p data-slot="dashboard-stock-empty" className="text-muted-foreground">
            {t("empty")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
