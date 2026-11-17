import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminCatalogList } from "@/components/admin/admin-catalog-list";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { listAdminCategories } from "@/lib/admin/catalog-text-store";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.categories" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/admin/categories", noIndex: true });
}

/** The four categories with their product counts (specs/008-admin-panel US6-1, FR-016). */
export default async function AdminCategoriesPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  await requireAdmin(locale, "/admin/categories");
  const t = await getTranslations({ locale, namespace: "admin.categories" });
  return (
    <>
      <AdminPageHeader title={t("title")} description={t("description")} />
      <AdminCatalogList kind="categories" rows={await listAdminCategories()} />
    </>
  );
}
