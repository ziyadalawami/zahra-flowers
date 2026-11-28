import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { ReviewView } from "@/lib/reviews/localize-review";
import type { RatingSummaryView } from "@/lib/reviews/review-rules";
import { RatingSummary } from "./rating-summary";
import { ReviewCard } from "./review-card";
import { ReviewPrompt } from "./review-prompt";

/**
 * The product page's reviews (specs/017-product-reviews FR-020 to FR-023, contracts/ui-reviews.md
 * "ProductReviews"): the summary, the visitor's prompt, the newest published reviews and a link
 * to all of them. Server-rendered with the prerendered page; only the prompt is per visitor.
 */
export async function ProductReviews({
  productSlug,
  rating,
  reviews,
  total,
  className,
}: {
  productSlug: string;
  rating: RatingSummaryView | null;
  reviews: readonly ReviewView[];
  total: number;
  className?: string;
}) {
  const t = await getTranslations("reviews.section");
  return (
    <section
      id="reviews"
      aria-labelledby="reviews-heading"
      className={`flex scroll-mt-24 flex-col gap-6 ${className ?? ""}`}
    >
      <div className="flex flex-col gap-4">
        <h2
          id="reviews-heading"
          className="text-[2.75rem] leading-[1.02] text-foreground sm:text-6xl [&:lang(ar)]:text-4xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-5xl"
        >
          {t("heading")}
        </h2>
        {rating ? (
          <RatingSummary rating={rating} variant="page" href="#reviews-list" />
        ) : (
          <p className="text-muted-foreground">{t("empty")}</p>
        )}
      </div>
      <ReviewPrompt productSlug={productSlug} />
      {reviews.length > 0 ? (
        <div
          id="reviews-list"
          data-slot="reviews-list"
          className="flex flex-col gap-6"
        >
          {reviews.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>
      ) : null}
      {total > reviews.length ? (
        <Link
          href={`/products/${productSlug}/reviews`}
          data-slot="reviews-see-all"
          className="relative inline-flex min-h-11 w-fit items-center rounded-sm border border-input px-4 label-text text-foreground transition-colors duration-150 hover:border-primary hover:text-primary"
        >
          {t("seeAll", { count: total })}
          <PendingLinkIndicator />
        </Link>
      ) : null}
    </section>
  );
}
