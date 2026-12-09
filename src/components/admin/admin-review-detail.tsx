import { CircleAlert } from "lucide-react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { ReviewPhotos } from "@/components/reviews/review-photos";
import { ReviewStatusBadge } from "@/components/reviews/review-status-badge";
import { StarRating } from "@/components/reviews/star-rating";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { localizeReviewProduct } from "@/lib/catalog/localize";
import { findReligiousTerm } from "@/lib/catalog/content-rules";
import { formatDateTime } from "@/lib/locale-format";
import { env } from "@/lib/env";
import { localizeReviewPhoto } from "@/lib/reviews/localize-review";
import type { AdminReviewDetailRow } from "@/lib/reviews/review-moderation-store";
import { reviewerDisplayName } from "@/lib/reviews/review-rules";
import { rejectReasonKey } from "@/lib/reviews/review-status";
import { ModerationForm } from "./moderation-form";

/** Wraps a name in Unicode isolates, so a name in the other script never reorders the sentence. */
function isolate(value: string): string {
  return `⁨${value}⁩`;
}

const HISTORY_KEYS = {
  PUBLISHED: "published",
  REJECTED: "rejected",
  TAKEN_DOWN: "takenDown",
  PHOTO_APPROVED: "photoApproved",
  PHOTO_REJECTED: "photoRejected",
} as const;

/**
 * One review for staff (specs/017-product-reviews FR-011, FR-013): the product, rating, text
 * exactly as written, the reviewer's account name and public name, dates, photos, a warning
 * when the text names a religious term, the decision form and the history.
 */
export async function AdminReviewDetail({ review }: { review: AdminReviewDetailRow }) {
  const t = await getTranslations("admin.reviews");
  const format = await getFormatter();
  const locale = (await getLocale()) as AppLocale;
  const product = localizeReviewProduct(review.product, locale);
  const photos = review.photos.map(localizeReviewPhoto);
  const displayName = reviewerDisplayName(review.user.name);
  const term = findReligiousTerm(review.body);
  const time = (at: Date) => formatDateTime(format, at, env.STORE_TIME_ZONE);

  return (
    <div className="flex flex-col gap-8">
      <Link
        href="/admin/reviews"
        className="text-link text-sm"
      >
        {t("detail.back")}
        <PendingLinkIndicator />
      </Link>

      {term ? (
        <Alert variant="destructive" data-slot="content-rule-warning">
          <CircleAlert aria-hidden="true" strokeWidth={1.25} />
          <AlertDescription>{t("contentRuleWarning", { term })}</AlertDescription>
        </Alert>
      ) : null}

      <dl className="grid gap-x-6 gap-y-4 panel p-4 sm:grid-cols-[auto_1fr] sm:p-6">
        <dt className="text-sm text-muted-foreground">{t("detail.product")}</dt>
        <dd className="flex flex-wrap gap-x-4 gap-y-1 text-foreground">
          <span className="font-medium">{product.name}</span>
          {/* Not loaded ahead: a prefetch that renders the shop page while this admin publishes
              can store the old page after publishing clears the cache (fix 2026-12-09). */}
          <Link href={`/products/${product.slug}`} prefetch={false} className="text-link-inline">
            {t("detail.viewInStore")}
            <PendingLinkIndicator />
          </Link>
          <Link href={`/admin/products/${product.id}`} className="text-link-inline">
            {t("detail.editProduct")}
            <PendingLinkIndicator />
          </Link>
        </dd>
        <dt className="text-sm text-muted-foreground">{t("detail.status")}</dt>
        <dd>
          <ReviewStatusBadge status={review.status} />
        </dd>
        {review.status === "REJECTED" && review.rejectReason ? (
          <>
            <dt className="text-sm text-muted-foreground">{t("detail.reason")}</dt>
            <dd className="text-foreground">{t(`reason.${rejectReasonKey(review.rejectReason)}`)}</dd>
          </>
        ) : null}
        <dt className="text-sm text-muted-foreground">{t("detail.rating")}</dt>
        <dd>
          <StarRating stars={review.rating} average={review.rating} />
        </dd>
        <dt className="text-sm text-muted-foreground">{t("detail.text")}</dt>
        <dd dir="auto" className="text-start leading-relaxed break-words whitespace-pre-line text-foreground">
          {review.body}
        </dd>
        <dt className="text-sm text-muted-foreground">{t("detail.reviewer")}</dt>
        <dd className="flex flex-col text-foreground">
          <bdi>{review.user.name}</bdi>
          <span className="text-sm text-muted-foreground">
            {t("detail.displayName", { name: isolate(displayName) })}
          </span>
        </dd>
        <dt className="text-sm text-muted-foreground">{t("detail.submitted")}</dt>
        <dd className="text-foreground">{time(review.submittedAt)}</dd>
        {review.publishedAt ? (
          <>
            <dt className="text-sm text-muted-foreground">{t("detail.published")}</dt>
            <dd className="text-foreground">{time(review.publishedAt)}</dd>
          </>
        ) : null}
        <dt className="text-sm text-muted-foreground">{t("detail.photos")}</dt>
        <dd>
          {photos.length > 0 ? (
            <ReviewPhotos
              photos={photos}
              name={displayName}
              showState
              stateLabels={{ PENDING: t("tabs.pending"), APPROVED: t("photoApprove"), REJECTED: t("photoReject") }}
            />
          ) : (
            <span className="text-muted-foreground">{t("detail.noPhotos")}</span>
          )}
        </dd>
      </dl>

      <ModerationForm reviewId={review.id} version={review.version} status={review.status} photos={photos} />

      <section aria-labelledby="review-history" className="flex flex-col gap-3">
        <h2 id="review-history" className="text-2xl text-foreground">
          {t("detail.history")}
        </h2>
        {review.history.length === 0 ? (
          <p className="text-muted-foreground">{t("detail.noHistory")}</p>
        ) : (
          <ol data-slot="review-history" className="flex flex-col gap-2">
            {review.history.map((event) => {
              const admin = event.adminName ?? t("history.unknownAdmin");
              const reason = event.reason ? t(`reason.${rejectReasonKey(event.reason)}`) : "";
              return (
                <li key={event.id} className="flex flex-col text-sm sm:flex-row sm:gap-4">
                  <span className="text-muted-foreground">{time(event.createdAt)}</span>
                  <span className="text-foreground">
                    {t(`history.${HISTORY_KEYS[event.action]}`, { admin: isolate(admin), reason })}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
