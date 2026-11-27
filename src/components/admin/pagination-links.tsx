import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";

type PaginationLinksProps = {
  pathname: "/admin/orders" | "/admin/reviews" | "/admin/coupons" | "/admin/customers" | `/admin/customers/${string}`;
  page: number;
  pageCount: number;
  /** The other query values to keep (status, search). */
  query: Record<string, string>;
};

const LINK_CLASSES =
  "label-text relative inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 transition-colors duration-150 hover:border-primary hover:text-primary";

/** Previous/Next links that keep the filters, with "Page X of Y" (research R12). */
export function PaginationLinks({ pathname, page, pageCount, query }: PaginationLinksProps) {
  const t = useTranslations("admin.orders.pagination");
  if (pageCount <= 1) return null;
  const href = (target: number) => ({
    pathname,
    query: target === 1 ? query : { ...query, page: String(target) },
  });

  return (
    <nav aria-label={t("label")} className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        {page > 1 ? (
          <Link href={href(page - 1)} rel="prev" className={LINK_CLASSES}>
            <ChevronLeft aria-hidden="true" strokeWidth={1.25} className="size-4 rtl:-scale-x-100" />
            {t("previous")}
            <PendingLinkIndicator />
          </Link>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground" aria-current="page">
        {t("page", { page, count: pageCount })}
      </p>
      <div className="min-w-0">
        {page < pageCount ? (
          <Link href={href(page + 1)} rel="next" className={LINK_CLASSES}>
            {t("next")}
            <ChevronRight aria-hidden="true" strokeWidth={1.25} className="size-4 rtl:-scale-x-100" />
            <PendingLinkIndicator />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
