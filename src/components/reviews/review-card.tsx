import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { formatPlacedDate } from "@/lib/checkout/format";
import { env } from "@/lib/env";
import type { ReviewView } from "@/lib/reviews/localize-review";
import { cn } from "@/lib/utils";
import { ReviewPhotos } from "./review-photos";
import { StarRating } from "./star-rating";

type ReviewCardProps = {
  review: ReviewView;
  /** Shown under the text: the status, reason and actions on the author's own reviews. */
  footer?: ReactNode;
  /** Show photo approval states (the author's own reviews). */
  showPhotoStates?: boolean;
  /** Heading level for the reviewer's name. */
  headingLevel?: "h3" | "h4";
  className?: string;
};

/**
 * One review (specs/017-product-reviews FR-021, contracts/ui-reviews.md "ReviewCard"): stars, the
 * reviewer's display name, the date and the text exactly as written, as plain text in its own
 * reading direction, then the photos. Server only (it reads the store's time zone).
 */
export function ReviewCard({ review, footer, showPhotoStates = false, headingLevel = "h3", className }: ReviewCardProps) {
  const t = useTranslations("reviews");
  const format = useFormatter();
  const Heading = headingLevel;
  return (
    <article
      data-slot="review-card"
      data-review-id={review.id}
      className={cn("flex flex-col gap-3 border-b border-border pb-6 last:border-b-0", className)}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <StarRating stars={review.rating} average={review.rating} />
        <Heading className="font-medium text-foreground" dir="auto">
          {review.displayName}
        </Heading>
        <time dateTime={review.date} className="text-sm text-muted-foreground">
          {formatPlacedDate(format, new Date(review.date), env.STORE_TIME_ZONE)}
        </time>
      </div>
      <p dir="auto" className="text-start leading-relaxed break-words whitespace-pre-line text-foreground">
        {review.body}
      </p>
      <ReviewPhotos
        photos={review.photos}
        name={review.displayName}
        showState={showPhotoStates}
        stateLabels={
          showPhotoStates
            ? { PENDING: t("photo.statePending"), APPROVED: t("photo.stateApproved"), REJECTED: t("photo.stateRejected") }
            : undefined
        }
      />
      {footer}
    </article>
  );
}
