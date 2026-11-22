import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminReviewTable, AdminReviewTabs } from "@/components/admin/admin-review-table";
import { PaginationLinks } from "@/components/admin/pagination-links";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { buildPageMetadata } from "@/lib/page-metadata";
import { listForAdmin } from "@/lib/reviews/review-moderation-store";
import { parseAdminReviewQuery } from "@/lib/reviews/review-schemas";
import type { ReviewStatusValue } from "@/lib/reviews/review-status";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamic = "force-dynamic";

const TAB_STATUS = { pending: "PENDING", published: "PUBLISHED", rejected: "REJECTED" } as const satisfies Record<
  string,
  ReviewStatusValue
>;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.reviews" });
  return buildPageMetadata({ title: t("title"), description: t("intro"), href: "/admin/reviews", noIndex: true });
}

/** Reviews by status, awaiting approval first (specs/017-product-reviews US2, FR-010). */
export default async function AdminReviewsPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const { tab, page } = parseAdminReviewQuery(await searchParams);
  const kept: Record<string, string> = tab === "pending" ? {} : { status: tab };
  const search = new URLSearchParams({ ...kept, ...(page > 1 ? { page: String(page) } : {}) }).toString();
  await requireAdmin(locale, `/admin/reviews${search ? `?${search}` : ""}`);
  const t = await getTranslations({ locale, namespace: "admin.reviews" });
  const result = await listForAdmin({ status: TAB_STATUS[tab], page });

  return (
    <>
      <AdminPageHeader title={t("title")} description={t("intro")} />
      <AdminReviewTabs current={tab} />
      <AdminReviewTable rows={result.rows} tab={tab} />
      <PaginationLinks pathname="/admin/reviews" page={result.page} pageCount={result.pageCount} query={kept} />
    </>
  );
}
