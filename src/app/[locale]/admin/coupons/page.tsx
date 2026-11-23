import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminCouponTable } from "@/components/admin/admin-coupon-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { CouponListFilters } from "@/components/admin/coupon-list-filters";
import { PaginationLinks } from "@/components/admin/pagination-links";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { listCoupons } from "@/lib/coupons/coupon-admin-store";
import { parseCouponListQuery } from "@/lib/coupons/coupon-schemas";
import { buildPageMetadata } from "@/lib/page-metadata";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Read on every request; no loading.tsx (links show PendingLinkIndicator).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.coupons" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/admin/coupons", noIndex: true });
}

/** The coupon list (specs/018-discount-coupons FR-018, contracts/routes.md "Admin pages"). */
export default async function AdminCouponsPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  await requireAdmin(locale, "/admin/coupons");
  // Lapsed card orders stop counting as uses before the counts are read (research R2).
  await sweepOverduePayments("render");
  const t = await getTranslations({ locale, namespace: "admin.coupons" });
  const query = parseCouponListQuery(await searchParams);
  const result = await listCoupons(query);
  const kept: Record<string, string> = {};
  if (query.status) kept.status = query.status;
  if (query.q) kept.q = query.q;

  return (
    <>
      <AdminPageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild>
            <Link href="/admin/coupons/new" className="relative">
              {t("new")}
              <PendingLinkIndicator />
            </Link>
          </Button>
        }
      />
      <div className="flex flex-col gap-4">
        <CouponListFilters query={query} />
        <AdminCouponTable rows={result.rows} filtered={Boolean(query.status || query.q)} />
        <PaginationLinks pathname="/admin/coupons" page={result.page} pageCount={result.pageCount} query={kept} />
      </div>
    </>
  );
}
