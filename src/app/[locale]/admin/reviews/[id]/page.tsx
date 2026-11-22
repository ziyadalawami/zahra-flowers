import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminReviewDetail } from "@/components/admin/admin-review-detail";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { localizeReviewProduct } from "@/lib/catalog/localize";
import { buildPageMetadata } from "@/lib/page-metadata";
import { readForAdmin } from "@/lib/reviews/review-moderation-store";

type PageProps = { params: Promise<{ locale: string; id: string }> };

export const dynamic = "force-dynamic";

const ID_PATTERN = /^[a-z0-9]{20,40}$/;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const t = await getTranslations({ locale, namespace: "admin.reviews" });
  return buildPageMetadata({ title: t("title"), description: t("intro"), href: `/admin/reviews/${id}`, noIndex: true });
}

/** One review and the staff decision on it (specs/017-product-reviews US2, FR-011 to FR-014). */
export default async function AdminReviewPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const { id } = await params;
  await requireAdmin(locale, `/admin/reviews/${id}`);
  if (!ID_PATTERN.test(id)) notFound();
  const review = await readForAdmin(id);
  if (!review) notFound();
  const t = await getTranslations({ locale, namespace: "admin.reviews" });
  const product = localizeReviewProduct(review.product, locale);

  return (
    <>
      <AdminPageHeader title={t("detailTitle", { product: product.name })} />
      <AdminReviewDetail review={review} />
    </>
  );
}
