import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { CatalogTextForm } from "@/components/admin/catalog-text-form";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { readCategory } from "@/lib/admin/catalog-text-store";
import { buildPageMetadata } from "@/lib/page-metadata";
import { saveCategoryAction } from "../actions";

type PageProps = { params: Promise<{ locale: string; categoryId: string }> };

export const dynamic = "force-dynamic";

const ID = /^[a-z0-9]{20,40}$/;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.categories" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/admin/categories", noIndex: true });
}

/** Edit a category's names (specs/008-admin-panel US6-2). */
export default async function AdminCategoryPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const { categoryId } = await params;
  const valid = ID.test(categoryId);
  await requireAdmin(locale, valid ? `/admin/categories/${categoryId}` : "/admin/categories");
  const category = valid ? await readCategory(categoryId) : null;
  if (!category) notFound();
  const t = await getTranslations({ locale, namespace: "admin.categories" });

  return (
    <>
      <Link
        href="/admin/categories"
        className="relative inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("backToList")}
        <PendingLinkIndicator />
      </Link>
      <AdminPageHeader title={t("editTitle", { name: locale === "ar" ? category.nameAr : category.nameEn })} />
      <CatalogTextForm
        kind="category"
        action={saveCategoryAction}
        id={category.id}
        slug={category.slug}
        initial={{ nameEn: category.nameEn, nameAr: category.nameAr }}
      />
    </>
  );
}
