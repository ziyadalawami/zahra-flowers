import { getTranslations } from "next-intl/server";
import { DashboardOrdersChart } from "@/components/admin/dashboard/dashboard-orders-chart";
import { DashboardPeriodPicker } from "@/components/admin/dashboard/dashboard-period-picker";
import { DashboardStatusCounts } from "@/components/admin/dashboard/dashboard-status-counts";
import { DashboardStockAlerts } from "@/components/admin/dashboard/dashboard-stock-alerts";
import { DashboardSummaryCards } from "@/components/admin/dashboard/dashboard-summary-cards";
import { DashboardTopProducts } from "@/components/admin/dashboard/dashboard-top-products";
import { StyleGuideSubheading } from "@/components/style-guide/style-guide-section";
import type { AppLocale } from "@/i18n/routing";
import { presetPeriod } from "@/lib/admin/dashboard-period";
import { averageOrderMinor, fillStatuses, type DayCount } from "@/lib/admin/dashboard-rules";
import { localizeName } from "@/lib/catalog/localize";
import { addDays, datesBetween } from "@/lib/checkout/delivery-date";
import { PRODUCT_SEEDS } from "../../../prisma/seed-data/products";

/** A fixed "today", so the samples never change with the date. */
const TODAY = "2026-11-26";
const WEEK = presetPeriod("7d", TODAY);
const WEEK_ORDERS = [4, 7, 0, 3, 9, 6, 5];
const MONTH_ORDERS = [3, 5, 2, 0, 4, 8, 6, 2, 3, 5, 7, 12, 9, 4, 2, 0, 3, 6, 5, 4, 8, 10, 7, 3, 2, 4, 6, 9, 11, 5];

function daysWith(counts: readonly number[]): DayCount[] {
  const dates = datesBetween(addDays(TODAY, 1 - counts.length), TODAY);
  return dates.map((date, index) => ({ date, orders: counts[index] }));
}

/**
 * Every admin dashboard piece with sample numbers (specs/022-admin-dashboard FR-018, tasks T017,
 * T021, T025, T029, T035): static seed names and fixed figures, so the style guide reads no
 * database. Each piece is shown filled and, where it has one, empty.
 */
export async function DashboardSample({ locale }: { locale: AppLocale }) {
  const t = await getTranslations({ locale, namespace: "styleGuide.dashboardSample" });
  const [first, second, third] = PRODUCT_SEEDS;
  const name = (index: number) => localizeName(PRODUCT_SEEDS[index], locale);
  // A very large total, to show it never overflows its card (spec Edge Cases "Large numbers").
  const salesMinor = 123_456_789;
  const paidOrders = 1284;

  return (
    <div className="flex flex-col gap-10">
      <p className="max-w-2xl text-muted-foreground">{t("note")}</p>

      <div>
        <StyleGuideSubheading>{t("cardsNote")}</StyleGuideSubheading>
        <DashboardSummaryCards
          summary={{ salesMinor, paidOrders, averageMinor: averageOrderMinor(salesMinor, paidOrders) }}
          newCustomers={37}
        />
      </div>

      <div className="flex flex-col gap-4">
        <StyleGuideSubheading>{t("pickerNote")}</StyleGuideSubheading>
        <DashboardPeriodPicker period={WEEK} today={TODAY} />
        <DashboardPeriodPicker
          period={WEEK}
          today={TODAY}
          error="customOrder"
          typed={{ from: "2026-11-20", to: "2026-11-12" }}
        />
      </div>

      <div className="flex flex-col gap-6">
        <StyleGuideSubheading>{t("chartNote")}</StyleGuideSubheading>
        <DashboardOrdersChart days={daysWith(WEEK_ORDERS)} />
        <DashboardOrdersChart days={daysWith(MONTH_ORDERS)} />
        <DashboardOrdersChart days={daysWith([0, 0, 0])} />
      </div>

      <div className="flex flex-col gap-6">
        <StyleGuideSubheading>{t("listsNote")}</StyleGuideSubheading>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <DashboardTopProducts
            products={[
              { productId: "sample-1", name: name(0), units: 42, amountMinor: first.priceMinor * 42 },
              { productId: "sample-2", name: name(1), units: 31, amountMinor: second.priceMinor * 31 },
              // A product deleted since it was sold: no link.
              { productId: null, name: name(2), units: 12, amountMinor: third.priceMinor * 12 },
            ]}
          />
          <DashboardStatusCounts
            counts={fillStatuses([
              { status: "PENDING", orders: 6 },
              { status: "PREPARING", orders: 3 },
              { status: "DELIVERED", orders: 48 },
              { status: "CANCELLED", orders: 2 },
            ])}
          />
          <DashboardTopProducts products={[]} />
          <DashboardStatusCounts counts={fillStatuses([])} />
        </div>
        <DashboardStockAlerts
          outOfStock={1}
          lowStock={2}
          alerts={[
            { productId: "sample-3", name: name(3), stock: 0 },
            { productId: "sample-4", name: name(4), stock: 2 },
            { productId: "sample-5", name: name(2), stock: 5 },
          ]}
        />
        <DashboardStockAlerts outOfStock={0} lowStock={0} alerts={[]} />
      </div>
    </div>
  );
}
