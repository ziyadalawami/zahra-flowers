import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { StarRating } from "@/components/reviews/star-rating";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { localizeReviewProduct } from "@/lib/catalog/localize";
import { formatPlacedDate } from "@/lib/checkout/format";
import { env } from "@/lib/env";
import type { AdminReviewListRow } from "@/lib/reviews/review-moderation-store";
import { ADMIN_REVIEW_TABS, type AdminReviewTab } from "@/lib/reviews/review-schemas";
import { reviewerDisplayName } from "@/lib/reviews/review-rules";
import { cn } from "@/lib/utils";

/** The status tabs of `/admin/reviews`, as links (specs/017-product-reviews FR-010). */
export async function AdminReviewTabs({ current }: { current: AdminReviewTab }) {
  const t = await getTranslations("admin.reviews");
  return (
    <nav aria-label={t("tabsLabel")}>
      <ul className="flex flex-wrap gap-2 border-b border-border">
        {ADMIN_REVIEW_TABS.map((tab) => (
          <li key={tab}>
            <Link
              href={tab === "pending" ? "/admin/reviews" : { pathname: "/admin/reviews", query: { status: tab } }}
              aria-current={tab === current ? "page" : undefined}
              className={cn(
                "relative -mb-px inline-flex min-h-11 items-center border-b-2 px-3 label-caps transition-colors duration-150",
                tab === current
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`tabs.${tab}`)}
              <PendingLinkIndicator />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** One page of reviews in a status (FR-010): cards on phones, a table on wide screens. */
export async function AdminReviewTable({ rows, tab }: { rows: readonly AdminReviewListRow[]; tab: AdminReviewTab }) {
  const t = await getTranslations("admin.reviews");
  const format = await getFormatter();
  const locale = (await getLocale()) as AppLocale;

  if (rows.length === 0) {
    return (
      <p role="status" className="rounded-lg border border-border bg-card p-6 text-muted-foreground">
        {t(`empty.${tab}`)}
      </p>
    );
  }

  const items = rows.map((row) => {
    const product = localizeReviewProduct(row.product, locale);
    return {
      ...row,
      productName: product.name,
      displayName: reviewerDisplayName(row.userName),
      date: formatPlacedDate(format, tab === "pending" ? row.submittedAt : row.updatedAt, env.STORE_TIME_ZONE),
    };
  });

  const openLink = (item: (typeof items)[number]) => (
    <Link
      href={`/admin/reviews/${item.id}`}
      aria-label={t("open", { product: item.productName })}
      className="relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
    >
      {item.productName}
      <PendingLinkIndicator />
    </Link>
  );

  return (
    <div data-slot="admin-review-list">
      <ul aria-label={t("title")} className="flex flex-col gap-3 md:hidden">
        {items.map((item) => (
          <li
            key={item.id}
            data-slot="admin-review-row"
            data-review-id={item.id}
            className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
          >
            {openLink(item)}
            <StarRating stars={item.rating} average={item.rating} size="sm" />
            <p dir="auto" className="text-start text-sm break-words text-foreground">
              {item.excerpt}
            </p>
            <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
              <bdi>{item.displayName}</bdi>
              <span>{item.date}</span>
              <span>{t("photosCount", { count: item.photoCount })}</span>
            </p>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
        <table className="w-full text-start text-sm">
          <caption className="sr-only">{t("title")}</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              {(["product", "rating", "review", "photos", "reviewer", "date"] as const).map((column) => (
                <th key={column} scope="col" className="label-caps px-4 py-3 text-start font-normal">
                  {t(`columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((item) => (
              <tr key={item.id} data-slot="admin-review-row" data-review-id={item.id}>
                <td className="max-w-48 px-4 py-1 break-words">{openLink(item)}</td>
                <td className="px-4 py-3">
                  <StarRating stars={item.rating} average={item.rating} size="sm" />
                </td>
                <td className="max-w-md px-4 py-3 break-words text-foreground" dir="auto">
                  {item.excerpt}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-foreground">{t("photosCount", { count: item.photoCount })}</td>
                <td className="px-4 py-3 text-foreground">
                  <bdi>{item.displayName}</bdi>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-foreground">{item.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
