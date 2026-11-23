import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AdminNotice } from "@/components/admin/admin-notice";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { DeleteProductForm } from "@/components/admin/delete-product-form";
import { ProductForm } from "@/components/admin/product-form";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { productFormValues } from "@/lib/admin/product-form-values";
import { listCategoryOptions, listOccasionOptions, readAdminProductForm } from "@/lib/admin/product-store";
import { MAX_PRICE_MAJOR } from "@/lib/catalog/catalog-limits";
import { env } from "@/lib/env";
import { currencyFractionDigits } from "@/lib/money";
import { buildPageMetadata } from "@/lib/page-metadata";
import { formatCount } from "@/lib/locale-format";

type PageProps = {
  params: Promise<{ locale: string; productId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamic = "force-dynamic";

const PRODUCT_ID = /^[a-z0-9]{20,40}$/;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.products" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/admin/products", noIndex: true });
}

/** Edit a product, or delete it (specs/008-admin-panel US3, US5). */
export default async function AdminProductPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const { productId } = await params;
  const valid = PRODUCT_ID.test(productId);
  await requireAdmin(locale, valid ? `/admin/products/${productId}` : "/admin/products");
  const product = valid ? await readAdminProductForm(productId) : null;
  if (!product) notFound();

  const query = await searchParams;
  const t = await getTranslations({ locale, namespace: "admin.products" });
  const format = await getFormatter();
  const [categories, occasions] = await Promise.all([listCategoryOptions(locale), listOccasionOptions(locale)]);
  const name = locale === "ar" ? product.nameAr : product.nameEn;
  const notice = query.created === "1" ? t("created") : query.saved === "1" ? t("saved") : null;

  return (
    <>
      <div className="flex flex-wrap gap-x-6">
        <Link
          href="/admin/products"
          className="relative inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("backToList")}
          <PendingLinkIndicator />
        </Link>
        <Link
          href={`/products/${product.slug}`}
          className="relative inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("viewInShop")}
          <PendingLinkIndicator />
        </Link>
      </div>
      <AdminPageHeader title={t("editTitle", { name })} />
      {notice ? <AdminNotice tone="success">{notice}</AdminNotice> : null}
      <ProductForm
        initial={productFormValues(product, currencyFractionDigits(env.STORE_CURRENCY))}
        productId={product.id}
        savedSlug={product.slug}
        imagePaths={Object.fromEntries(product.photos.map((photo) => [photo.imageId, photo.path]))}
        categories={categories}
        occasions={occasions}
        currency={env.STORE_CURRENCY}
        maxPrice={formatCount(format, MAX_PRICE_MAJOR)}
        currentStock={product.stock}
      />
      <DeleteProductForm productId={product.id} />
    </>
  );
}
