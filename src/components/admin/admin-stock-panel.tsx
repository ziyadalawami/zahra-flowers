import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

const LINK_CLASSES =
  "relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline";

/**
 * The overview's stock panel (specs/011-product-inventory FR-021, contracts/ui-stock.md "Admin
 * overview stock panel"): how many products are out of stock or low, each linking to the filtered
 * product list.
 */
export async function AdminStockPanel({ outOfStock, lowStock }: { outOfStock: number; lowStock: number }) {
  const t = await getTranslations("admin.home.stock");
  return (
    <Card data-slot="admin-stock-panel">
      <CardHeader>
        <CardTitle className="font-display text-2xl">{t("title")}</CardTitle>
      </CardHeader>
      <CardContent>
        {outOfStock === 0 && lowStock === 0 ? (
          <p className="text-muted-foreground">{t("allInStock")}</p>
        ) : (
          <ul className="flex flex-col gap-1 sm:flex-row sm:gap-6">
            <li>
              <Link href="/admin/products?stock=out" data-slot="admin-stock-out" className={LINK_CLASSES}>
                {t("outOfStock", { count: outOfStock })}
                <PendingLinkIndicator />
              </Link>
            </li>
            <li>
              <Link href="/admin/products?stock=low" data-slot="admin-stock-low" className={LINK_CLASSES}>
                {t("lowStock", { count: lowStock })}
                <PendingLinkIndicator />
              </Link>
            </li>
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
