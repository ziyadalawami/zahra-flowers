import { ChevronLeft, ChevronRight, EllipsisIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { pageItems, type PageWindow } from "@/lib/catalog/pagination";
import { toSearchParams, type ShopQuery } from "@/lib/catalog/shop-query";
import { cn } from "@/lib/utils";
import { formatCount } from "@/lib/locale-format";

type ListingPaginationProps = {
  /** The listing path without the locale: `/shop`, `/shop/{category}` or `/occasions/{slug}`. */
  basePath: string;
  query: ShopQuery;
  window: PageWindow;
};

const LINK_CLASSES =
  "relative inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-sm border border-border bg-card px-3 text-base text-foreground transition-colors duration-150 hover:border-primary hover:text-primary";

/**
 * Page links under a listing (specs/010-product-extras FR-009 to FR-012, research R9): previous,
 * the first and last page, the pages around the current one, and next. Plain links, so they work
 * without JavaScript; each keeps the search, filters and sort and ends in `#results`, so the view
 * starts at the top of the list. Renders nothing when everything fits on one page.
 */
export async function ListingPagination({ basePath, query, window }: ListingPaginationProps) {
  if (window.pageCount <= 1) {
    return null;
  }
  const t = await getTranslations("listing.pagination");
  const format = await getFormatter();
  // Western digits in both languages, the site's choice (004 research R3, like prices).
  const number = (value: number) => formatCount(format, value);
  const { page, pageCount } = window;

  const base: Record<string, string[]> = {};
  const params = toSearchParams(query);
  for (const key of new Set(params.keys())) {
    base[key] = params.getAll(key);
  }
  const href = (target: number) => ({
    pathname: basePath,
    query: target === 1 ? base : { ...base, page: String(target) },
    hash: "results",
  });

  return (
    <nav aria-label={t("label")} data-slot="listing-pagination" className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
      <div className="flex w-full justify-between gap-3 sm:contents">
        {page > 1 ? (
          <Link href={href(page - 1)} rel="prev" className={cn(LINK_CLASSES, "label-caps sm:order-first")}>
            <ChevronLeft aria-hidden="true" strokeWidth={1.25} className="size-4 rtl:-scale-x-100" />
            {t("previous")}
            <PendingLinkIndicator />
          </Link>
        ) : (
          <span aria-hidden="true" className="sm:hidden" />
        )}
        {page < pageCount ? (
          <Link href={href(page + 1)} rel="next" className={cn(LINK_CLASSES, "label-caps sm:order-last")}>
            {t("next")}
            <ChevronRight aria-hidden="true" strokeWidth={1.25} className="size-4 rtl:-scale-x-100" />
            <PendingLinkIndicator />
          </Link>
        ) : null}
      </div>
      <ol className="flex flex-wrap items-center justify-center gap-2">
        {pageItems(page, pageCount).map((item) =>
          item.kind === "gap" ? (
            <li key={item.key} aria-hidden="true" className="flex min-h-11 items-end px-1 pb-2 text-muted-foreground">
              <EllipsisIcon strokeWidth={1.25} className="size-4" />
            </li>
          ) : (
            <li key={item.page}>
              {item.page === page ? (
                <span
                  aria-current="page"
                  className={cn(LINK_CLASSES, "border-primary bg-primary text-primary-foreground hover:text-primary-foreground")}
                >
                  <span className="sr-only">{t("current", { page: number(item.page) })}</span>
                  <span aria-hidden="true">{number(item.page)}</span>
                </span>
              ) : (
                <Link href={href(item.page)} aria-label={t("page", { page: number(item.page) })} className={LINK_CLASSES}>
                  {number(item.page)}
                  <PendingLinkIndicator />
                </Link>
              )}
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}
