import { getFormatter, getTranslations } from "next-intl/server";
import type { PageWindow } from "@/lib/catalog/pagination";
import { formatCount } from "@/lib/locale-format";

type ListingSummaryProps = {
  window: PageWindow;
  /** Whether a search or filter is active. */
  active: boolean;
};

/**
 * The listing's only result count (specs/010-product-extras FR-009, FR-013): "Showing 25–48 of
 * 60" when there is more than one page, otherwise the match count while a search or filter is
 * active (as before). It counts every match, not just this page. The element stays mounted, so
 * the new range is announced after a client navigation (FR-012).
 */
export async function ListingSummary({ window, active }: ListingSummaryProps) {
  const t = await getTranslations("listing.summary");
  const tFilters = await getTranslations("filters");
  const format = await getFormatter();
  // Western digits in both languages, the site's choice (004 research R3, like prices).
  const number = (value: number) => formatCount(format, value);
  const text =
    window.pageCount > 1
      ? t("range", {
          start: number(window.start + 1),
          end: number(window.end),
          total: number(window.total),
        })
      : active
        ? tFilters("resultCount", { count: window.total })
        : null;
  return (
    <p role="status" data-slot="result-count" className="text-base text-muted-foreground">
      {text}
    </p>
  );
}
