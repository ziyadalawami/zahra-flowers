import Image from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import type { AdminProductRow, CatalogOption } from "@/lib/admin/product-store";
import { formatCount } from "@/lib/locale-format";

type AdminProductTableProps = {
  rows: readonly AdminProductRow[];
  categories: readonly CatalogOption[];
  q: string;
  category: string;
  /** `low`, `out` or "" (specs/011-product-inventory FR-022). */
  stock: string;
};

const SELECT_CLASSES =
  "min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground focus-visible:border-primary sm:w-auto";

/**
 * The product list with its search and category filter (specs/008-admin-panel FR-007, US3-1,
 * research R16). The filter is a plain GET form, so it works without JavaScript.
 */
export async function AdminProductTable({ rows, categories, q, category, stock }: AdminProductTableProps) {
  const t = await getTranslations("admin.products");
  const tCommon = await getTranslations("admin.common");
  const format = await getFormatter();
  const filtered = Boolean(q || category || stock);

  // specs/011-product-inventory FR-020: a badge beside the name for low or no stock.
  const levelBadge = (row: AdminProductRow) =>
    row.stockLevel === "ok" ? null : (
      <Badge
        variant={row.stockLevel === "out" ? "destructive-outline" : "warning"}
        data-slot="admin-stock-level"
        data-level={row.stockLevel}
      >
        {row.stockLevel === "out" ? t("stock.levelOut") : t("stock.levelLow")}
      </Badge>
    );

  const stockCount = (row: AdminProductRow) => (
    <span data-slot="admin-product-stock" className="tabular-nums">
      {formatCount(format, row.stock)}
    </span>
  );

  const thumbnail = (row: AdminProductRow) =>
    row.mainImage ? (
      <div className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-sm bg-muted">
        <Image src={row.mainImage.path} alt={row.mainImage.alt} fill sizes="56px" className="object-cover" />
      </div>
    ) : (
      <div className="aspect-[4/5] w-14 shrink-0 rounded-sm bg-muted" />
    );

  const editLink = (row: AdminProductRow) => (
    <Link
      href={`/admin/products/${row.id}`}
      aria-label={tCommon("editNamed", { name: row.name })}
      className="label-text relative inline-flex min-h-11 items-center rounded-full border border-border px-4 transition-colors duration-150 hover:border-primary hover:text-primary"
    >
      {tCommon("edit")}
      <PendingLinkIndicator />
    </Link>
  );

  const featured = (row: AdminProductRow) => (
    <span className={row.featured ? "text-foreground" : "text-muted-foreground"}>
      {row.featured ? t("featuredYes") : t("featuredNo")}
    </span>
  );

  return (
    <div className="flex flex-col gap-4">
      <form
        method="get"
        data-slot="product-list-filters"
        className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-end sm:p-6"
      >
        <div className="flex flex-1 flex-col gap-2">
          <label htmlFor="product-search" className="text-sm font-medium text-foreground">
            {t("search.label")}
          </label>
          <Input id="product-search" type="search" name="q" defaultValue={q} maxLength={100} autoComplete="off" />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="product-category" className="text-sm font-medium text-foreground">
            {t("filterCategory")}
          </label>
          <select id="product-category" name="category" defaultValue={category} className={SELECT_CLASSES}>
            <option value="">{t("allCategories")}</option>
            {categories.map((option) => (
              <option key={option.id} value={option.slug}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="product-stock" className="text-sm font-medium text-foreground">
            {t("stock.filterLabel")}
          </label>
          <select id="product-stock" name="stock" defaultValue={stock} className={SELECT_CLASSES}>
            <option value="">{t("stock.filterAll")}</option>
            <option value="low">{t("stock.filterLow")}</option>
            <option value="out">{t("stock.filterOut")}</option>
          </select>
        </div>
        <Button type="submit">{t("search.submit")}</Button>
      </form>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <p className="text-muted-foreground" data-slot="admin-product-count">
          {t("count", { count: rows.length })}
        </p>
        {filtered ? (
          <Link
            href="/admin/products"
            className="relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("search.clear")}
            <PendingLinkIndicator />
          </Link>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p role="status" className="rounded-lg border border-border bg-card p-6 text-muted-foreground">
          {filtered ? t("emptyFiltered") : t("empty")}
        </p>
      ) : (
        <div data-slot="admin-product-list">
          <ul aria-label={t("listLabel")} className="flex flex-col gap-3 md:hidden">
            {rows.map((row) => (
              <li
                key={row.id}
                data-slot="admin-product-row"
                data-product-slug={row.slug}
                className="flex items-center gap-4 rounded-lg border border-border bg-card p-4"
              >
                {thumbnail(row)}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium break-words text-foreground">{row.name}</span>
                    {levelBadge(row)}
                  </span>
                  <span className="text-sm text-muted-foreground">{row.categoryName}</span>
                  <span className="flex flex-wrap gap-x-3 text-sm">
                    <Price amountMinor={row.priceMinor} />
                    <span data-slot="admin-product-stock-inline" className="text-foreground tabular-nums">
                      {t("stock.inline", { count: row.stock })}
                    </span>
                    {featured(row)}
                  </span>
                </div>
                {editLink(row)}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
            <table className="w-full text-start text-sm">
              <caption className="sr-only">{t("listLabel")}</caption>
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  {(["photo", "name", "category", "price"] as const).map((column) => (
                    <th key={column} scope="col" className="label-text px-4 py-3 text-start font-normal">
                      {t(`columns.${column}`)}
                    </th>
                  ))}
                  <th scope="col" className="label-text px-4 py-3 text-end font-normal">
                    {t("stock.column")}
                  </th>
                  {(["featured", "actions"] as const).map((column) => (
                    <th key={column} scope="col" className="label-text px-4 py-3 text-start font-normal">
                      {t(`columns.${column}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.id} data-slot="admin-product-row" data-product-slug={row.slug}>
                    <td className="px-4 py-2">{thumbnail(row)}</td>
                    <td className="max-w-64 px-4 py-2 font-medium break-words text-foreground">
                      <span className="flex flex-wrap items-center gap-2">
                        {row.name}
                        {levelBadge(row)}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-foreground">{row.categoryName}</td>
                    <td className="px-4 py-2 text-foreground">
                      <Price amountMinor={row.priceMinor} />
                    </td>
                    <td className="px-4 py-2 text-end text-foreground">{stockCount(row)}</td>
                    <td className="px-4 py-2">{featured(row)}</td>
                    <td className="px-4 py-2">{editLink(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
