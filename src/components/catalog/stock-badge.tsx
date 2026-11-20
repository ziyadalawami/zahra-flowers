import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/**
 * The "Out of stock" label (specs/011-product-inventory FR-007, contracts/ui-stock.md). Muted, not
 * destructive: a sold-out product isn't an error. It is hidden from assistive tech where
 * `StockSuffix` already says it in the product link's text.
 */
export function StockBadge({ className, decorative = false }: { className?: string; decorative?: boolean }) {
  const t = useTranslations("catalog");
  return (
    <Badge variant="muted" data-slot="stock-badge" aria-hidden={decorative || undefined} className={className}>
      {t("outOfStock")}
    </Badge>
  );
}

/** ", out of stock", read only by screen readers as part of a card's link text. */
export function StockSuffix() {
  const t = useTranslations("catalog");
  return <span className="sr-only">{t("outOfStockSuffix")}</span>;
}

/** A card's badge, over the photo's top-start corner. */
export function CardStockBadge() {
  return <StockBadge decorative className={cn("absolute start-2 top-2 z-10 shadow-sm")} />;
}
