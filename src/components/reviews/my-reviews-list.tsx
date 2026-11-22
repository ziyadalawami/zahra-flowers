import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { ReviewProductView } from "@/lib/catalog/localize";
import type { OwnReviewView } from "@/lib/reviews/localize-review";
import { rejectReasonKey } from "@/lib/reviews/review-status";
import { DeleteReviewForm } from "./delete-review-form";
import { ReviewCard } from "./review-card";
import { ReviewStatusBadge } from "./review-status-badge";

export type MyReviewItem = { review: OwnReviewView; product: ReviewProductView };

/**
 * The customer's own reviews (specs/017-product-reviews FR-025, FR-027, FR-028): each with the
 * product, its status, the reason when it wasn't published, every photo with its state, "Edit"
 * and the two-step delete.
 */
export async function MyReviewsList({ items }: { items: readonly MyReviewItem[] }) {
  const t = await getTranslations("reviews");
  if (items.length === 0) {
    return <p className="text-muted-foreground">{t("mine.empty")}</p>;
  }
  return (
    <ul data-slot="my-reviews-list" className="flex flex-col gap-6">
      {items.map(({ review, product }) => (
        <li key={review.id} data-review-id={review.id} className="rounded-sm border border-border bg-card p-4 sm:p-6">
          <h3 className="mb-3 font-display text-xl text-foreground">
            <Link href={`/products/${product.slug}`} className="relative hover:text-primary hover:underline">
              {product.name}
              <PendingLinkIndicator />
            </Link>
          </h3>
          <ReviewCard
            review={review}
            showPhotoStates
            headingLevel="h4"
            className="border-b-0 pb-0"
            footer={
              <div className="flex flex-col gap-3">
                <ReviewStatusBadge status={review.status} />
                {review.status === "REJECTED" && review.rejectReason ? (
                  <p className="text-sm text-foreground">
                    {t("reason.label", { reason: t(`reason.${rejectReasonKey(review.rejectReason)}`) })}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-start gap-2">
                  <Link
                    href={`/reviews/${product.slug}`}
                    aria-label={t("mine.editFor", { product: product.name })}
                    className="relative inline-flex min-h-11 items-center rounded-sm border border-input px-4 label-caps text-foreground transition-colors duration-150 hover:border-primary hover:text-primary"
                  >
                    {t("mine.edit")}
                    <PendingLinkIndicator />
                  </Link>
                  <DeleteReviewForm reviewId={review.id} />
                </div>
              </div>
            }
          />
        </li>
      ))}
    </ul>
  );
}
