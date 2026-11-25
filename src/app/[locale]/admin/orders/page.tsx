import type { Metadata } from "next";
import { XIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AdminOrderTable } from "@/components/admin/admin-order-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { OrderListFilters } from "@/components/admin/order-list-filters";
import { PaginationLinks } from "@/components/admin/pagination-links";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { listAdminOrders } from "@/lib/admin/order-admin-store";
import { orderListQuerySchema } from "@/lib/admin/order-status-rules";
import { normalizeOrderNumberInput } from "@/lib/checkout/order-rules";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.orders" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/admin/orders", noIndex: true });
}

/** All customers' orders, newest first (specs/008-admin-panel US2, FR-018, research R12). */
export default async function AdminOrdersPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const query = orderListQuerySchema.parse(await searchParams);
  // The kept query, rebuilt from validated values (also the return path after logging in).
  const kept: Record<string, string> = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.q ? { q: query.q } : {}),
    ...(query.date ? { date: query.date } : {}),
    ...(query.slot ? { slot: query.slot } : {}),
    ...(query.payment ? { payment: query.payment } : {}),
    ...(query.coupon ? { coupon: query.coupon } : {}),
  };
  const search = new URLSearchParams({ ...kept, ...(query.page > 1 ? { page: String(query.page) } : {}) }).toString();
  await requireAdmin(locale, `/admin/orders${search ? `?${search}` : ""}`);
  // Cancel overdue card orders and release their held stock and slots before listing, so staff
  // never see a lapsed order as Pending (specs/015-card-payments research R9; the cron is daily).
  await sweepOverduePayments("render");
  const t = await getTranslations({ locale, namespace: "admin.orders" });

  const number = query.q ? normalizeOrderNumberInput(query.q) : null;
  const invalidNumber = Boolean(query.q) && number === null;
  const result = invalidNumber
    ? { rows: [], page: 1, pageCount: 1, total: 0 }
    : await listAdminOrders({
        status: query.status,
        number: number ?? undefined,
        page: query.page,
        date: query.date,
        slot: query.slot,
        payment: query.payment,
        coupon: query.coupon,
      });

  return (
    <>
      <AdminPageHeader title={t("title")} description={t("description")} />
      <OrderListFilters
        status={query.status}
        q={query.q}
        date={query.date}
        slot={query.slot}
        payment={query.payment}
        coupon={query.coupon}
        invalidNumber={invalidNumber}
      />
      {query.coupon ? (
        <div className="flex flex-wrap gap-2">
          <Link
            href={{ pathname: "/admin/orders", query: Object.fromEntries(Object.entries(kept).filter(([key]) => key !== "coupon")) }}
            aria-label={t("filters.removeCoupon")}
            data-slot="order-filter-chip"
            className="relative inline-flex min-h-11 items-center gap-2 rounded-full border border-primary bg-secondary px-4 text-sm text-foreground transition-colors duration-150 hover:border-primary/70"
          >
            {t.rich("filters.couponChip", { code: () => <bdi dir="ltr">{query.coupon}</bdi> })}
            <XIcon strokeWidth={1.25} className="size-4" aria-hidden="true" />
            <PendingLinkIndicator />
          </Link>
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground" data-slot="admin-order-count">
        {t("count", { count: result.total })}
      </p>
      <AdminOrderTable rows={result.rows} filtered={Boolean(query.status || query.q || query.date || query.slot || query.payment || query.coupon)} />
      <PaginationLinks pathname="/admin/orders" page={result.page} pageCount={result.pageCount} query={kept} />
    </>
  );
}
