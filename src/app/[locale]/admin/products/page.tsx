import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { AdminNotice } from "@/components/admin/admin-notice";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminProductTable } from "@/components/admin/admin-product-table";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { listAdminProducts, listCategoryOptions } from "@/lib/admin/product-store";
import { normalizeSearchText } from "@/lib/catalog/search-text";
import { isValidSlug } from "@/lib/catalog/slug";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamic = "force-dynamic";

const querySchema = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  category: z
    .string()
    .refine(isValidSlug)
    .catch("")
    .default(""),
  deleted: z.literal("1").optional().catch(undefined),
  // specs/011-product-inventory FR-022: low or out of stock only.
  stock: z.enum(["low", "out"]).optional().catch(undefined),
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.products" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/admin/products", noIndex: true });
}

/** Every product, with a name search and a category filter (specs/008-admin-panel US3-1, R16). */
export default async function AdminProductsPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const query = querySchema.parse(await searchParams);
  const kept = new URLSearchParams({
    ...(query.q ? { q: query.q } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.stock ? { stock: query.stock } : {}),
  }).toString();
  await requireAdmin(locale, `/admin/products${kept ? `?${kept}` : ""}`);
  const t = await getTranslations({ locale, namespace: "admin.products" });

  const [products, categories] = await Promise.all([listAdminProducts(locale), listCategoryOptions(locale)]);
  const needle = normalizeSearchText(query.q);
  const rows = products.filter(
    (product) =>
      (!query.category || product.categorySlug === query.category) &&
      (!query.stock || product.stockLevel === query.stock) &&
      (!needle ||
        normalizeSearchText(product.nameEn).includes(needle) ||
        normalizeSearchText(product.nameAr).includes(needle)),
  );

  return (
    <>
      <AdminPageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild>
            <Link href="/admin/products/new" className="relative">
              {t("add")}
              <PendingLinkIndicator />
            </Link>
          </Button>
        }
      />
      {query.deleted ? <AdminNotice tone="success">{t("deleted")}</AdminNotice> : null}
      <AdminProductTable
        rows={rows}
        categories={categories}
        q={query.q}
        category={query.category}
        stock={query.stock ?? ""}
      />
    </>
  );
}
