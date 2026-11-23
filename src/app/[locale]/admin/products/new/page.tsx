import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ProductForm } from "@/components/admin/product-form";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { EMPTY_PRODUCT_FORM } from "@/lib/admin/product-form-values";
import { listCategoryOptions, listOccasionOptions } from "@/lib/admin/product-store";
import { MAX_PRICE_MAJOR } from "@/lib/catalog/catalog-limits";
import { env } from "@/lib/env";
import { buildPageMetadata } from "@/lib/page-metadata";
import { formatCount } from "@/lib/locale-format";

type PageProps = { params: Promise<{ locale: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.products" });
  return buildPageMetadata({
    title: t("newTitle"),
    description: t("newDescription"),
    href: "/admin/products/new",
    noIndex: true,
  });
}

/** Add a product (specs/008-admin-panel US4). */
export default async function AdminNewProductPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  await requireAdmin(locale, "/admin/products/new");
  const t = await getTranslations({ locale, namespace: "admin.products" });
  const format = await getFormatter();
  const [categories, occasions] = await Promise.all([listCategoryOptions(locale), listOccasionOptions(locale)]);

  return (
    <>
      <Link
        href="/admin/products"
        className="relative inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("backToList")}
        <PendingLinkIndicator />
      </Link>
      <AdminPageHeader title={t("newTitle")} description={t("newDescription")} />
      <ProductForm
        initial={EMPTY_PRODUCT_FORM}
        savedSlug=""
        imagePaths={{}}
        categories={categories}
        occasions={occasions}
        currency={env.STORE_CURRENCY}
        maxPrice={formatCount(format, MAX_PRICE_MAJOR)}
      />
    </>
  );
}
