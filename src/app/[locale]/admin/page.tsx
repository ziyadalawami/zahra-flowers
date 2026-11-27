import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { DashboardOrdersChart } from "@/components/admin/dashboard/dashboard-orders-chart";
import { DashboardPeriodPicker, RANGE_LABEL_KEYS } from "@/components/admin/dashboard/dashboard-period-picker";
import { DashboardStatusCounts } from "@/components/admin/dashboard/dashboard-status-counts";
import { DashboardStockAlerts } from "@/components/admin/dashboard/dashboard-stock-alerts";
import { DashboardSummaryCards } from "@/components/admin/dashboard/dashboard-summary-cards";
import { DashboardTopProducts } from "@/components/admin/dashboard/dashboard-top-products";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { dashboardQuerySchema, resolvePeriod } from "@/lib/admin/dashboard-period";
import {
  countNewCustomers,
  countOrdersByStatus,
  countOrdersPerDay,
  readSalesSummary,
  readStockAlerts,
  readTopProducts,
} from "@/lib/admin/dashboard-store";
import { countRefundsNeeded } from "@/lib/admin/order-admin-store";
import { storeDateTime } from "@/lib/checkout/delivery-date";
import { env } from "@/lib/env";
import { formatCalendarDay } from "@/lib/locale-format";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { buildPageMetadata } from "@/lib/page-metadata";
import { countAwaiting } from "@/lib/reviews/review-moderation-store";
import { cn } from "@/lib/utils";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Reads the session on every request; never indexed (specs/008-admin-panel FR-006, research R16).
// The figures are read fresh on every load, never cached (specs/022-admin-dashboard FR-020).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin" });
  return buildPageMetadata({
    title: t("nav.dashboard"),
    description: t("meta.description"),
    href: "/admin",
    noIndex: true,
  });
}

type Notice = { slot: string; href: ComponentProps<typeof Link>["href"]; text: string; urgent: boolean };

/**
 * The panel's home is the store dashboard (specs/022-admin-dashboard FR-001, contracts/ui.md "Page
 * order") for the period in the address. The section tabs above it are the panel's only menu
 * (2026-11-26: the section cards that repeated them were removed). What needs a staff member now
 * (paid orders to refund, reviews to approve) comes first, in one "Needs attention" strip.
 */
export default async function AdminHomePage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  await requireAdmin(locale, "/admin");
  // Release lapsed card-order holds first, so no overdue order is counted (015 research R9, FR-020).
  await sweepOverduePayments("render");
  const t = await getTranslations({ locale, namespace: "admin" });
  const format = await getFormatter({ locale });

  const today = storeDateTime(new Date(), env.STORE_TIME_ZONE).date;
  const { period, error, typed } = resolvePeriod(dashboardQuerySchema.parse(await searchParams), today);

  const [summary, newCustomers, days, topProducts, statusCounts, stock, refundsNeeded, reviewsAwaiting] =
    await Promise.all([
      readSalesSummary(period),
      countNewCustomers(period),
      countOrdersPerDay(period),
      readTopProducts(period, locale),
      countOrdersByStatus(period),
      readStockAlerts(locale),
      countRefundsNeeded(),
      countAwaiting(),
    ]);

  const notices: Notice[] = [];
  if (refundsNeeded > 0) {
    // Paid orders that were cancelled and still need a refund by hand (015 FR-022).
    notices.push({
      slot: "admin-refunds-needed",
      href: { pathname: "/admin/orders", query: { status: "CANCELLED", payment: "paid" } },
      text: t("refundsNeeded", { count: refundsNeeded }),
      urgent: true,
    });
  }
  if (reviewsAwaiting > 0) {
    // Reviews waiting for a staff decision (specs/017-product-reviews FR-015).
    notices.push({
      slot: "admin-reviews-awaiting",
      href: "/admin/reviews",
      text: t("reviewsAwaiting", { count: reviewsAwaiting }),
      urgent: false,
    });
  }

  const range = t(`dashboard.period.${RANGE_LABEL_KEYS[period.kind]}`);
  const periodLabel =
    period.from === period.to
      ? t("dashboard.periodLabelDay", {
          range,
          date: formatCalendarDay(format, period.from),
        })
      : t("dashboard.periodLabel", {
          range,
          from: formatCalendarDay(format, period.from),
          to: formatCalendarDay(format, period.to),
        });

  return (
    <>
      <AdminPageHeader title={t("nav.dashboard")} description={periodLabel} />
      <div className="flex flex-col gap-6">
        {notices.length > 0 ? (
          <section
            aria-labelledby="admin-attention-heading"
            data-slot="admin-attention"
            className="flex flex-col gap-x-6 rounded-md border border-border bg-card px-5 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:px-6"
          >
            <h2 id="admin-attention-heading" className="label-text py-2 text-muted-foreground sm:py-0">
              {t("home.attention")}
            </h2>
            <ul className="flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-6">
              {notices.map((notice) => (
                <li key={notice.slot}>
                  <Link
                    href={notice.href}
                    data-slot={notice.slot}
                    className={cn(
                      "relative inline-flex min-h-11 items-center gap-2.5 font-medium underline-offset-4 hover:underline",
                      notice.urgent ? "text-destructive" : "text-primary",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn("size-1.5 shrink-0 rounded-full", notice.urgent ? "bg-destructive" : "bg-primary")}
                    />
                    {notice.text}
                    <PendingLinkIndicator />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <DashboardPeriodPicker period={period} error={error} typed={typed} today={today} />
        <DashboardSummaryCards summary={summary} newCustomers={newCustomers} />
        <DashboardOrdersChart days={days} />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <DashboardTopProducts products={topProducts} />
          <DashboardStatusCounts counts={statusCounts} />
        </div>
        <DashboardStockAlerts {...stock} />
      </div>
    </>
  );
}
