import { getFormatter, getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { TopProduct } from "@/lib/admin/dashboard-rules";
import { formatCount } from "@/lib/locale-format";

/**
 * The period's best sellers (specs/022-admin-dashboard FR-014, contracts/ui.md
 * "DashboardTopProducts"): units sold and item sales amount, best first, from sales only. A product
 * that still exists links to its admin page; a deleted one shows the name it was sold with.
 */
export async function DashboardTopProducts({ products }: { products: TopProduct[] }) {
  const t = await getTranslations("admin.dashboard.topProducts");
  const format = await getFormatter();

  return (
    <Card data-slot="dashboard-top-products" className="h-full gap-5">
      <CardHeader>
        <h2 className="font-display text-2xl leading-snug break-words">{t("title")}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t("note")}</p>
      </CardHeader>
      <CardContent>
        {products.length === 0 ? (
          <p data-slot="dashboard-top-products-empty" className="text-muted-foreground">
            {t("empty")}
          </p>
        ) : (
          <ol className="flex flex-col">
            {products.map((product, index) => (
              <li
                key={product.productId ?? `sold:${product.name}`}
                data-slot="dashboard-top-product"
                data-product-id={product.productId ?? ""}
                className="flex items-start gap-3 border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0"
              >
                <span className="w-6 shrink-0 pt-0.5 font-display text-lg leading-none text-muted-foreground tabular-nums">
                  {formatCount(format, index + 1)}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  {product.productId ? (
                    <Link
                      href={`/admin/products/${product.productId}`}
                      data-slot="dashboard-top-product-name"
                      className="relative inline-flex min-h-11 w-fit items-center font-medium break-words text-foreground underline-offset-4 transition-colors duration-150 hover:text-primary hover:underline sm:min-h-0"
                    >
                      {product.name}
                      <PendingLinkIndicator />
                    </Link>
                  ) : (
                    <span data-slot="dashboard-top-product-name" className="font-medium break-words text-foreground">
                      {product.name}
                    </span>
                  )}
                  <span className="text-sm text-muted-foreground">
                    {product.productId ? t("units", { count: product.units }) : `${t("units", { count: product.units })} · ${t("deleted")}`}
                  </span>
                </div>
                <Price amountMinor={product.amountMinor} className="shrink-0 pt-0.5 font-medium text-foreground" />
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
