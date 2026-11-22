"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/lib/auth/auth-client";
import type { ReviewStatusAnswer } from "@/lib/reviews/review-store";
import { REJECT_REASONS, rejectReasonKey, REVIEW_STATUSES } from "@/lib/reviews/review-status";
import { ReviewStatusBadge } from "./review-status-badge";

type Loaded = { userId: string; answer: ReviewStatusAnswer | "failed" };

const LINK = "relative w-fit font-medium text-primary underline underline-offset-4 hover:text-foreground";

function isAnswer(value: unknown): value is ReviewStatusAnswer {
  if (typeof value !== "object" || value === null || !("state" in value)) return false;
  const { state } = value as { state: unknown };
  if (state === "eligible" || state === "ineligible") return true;
  if (state !== "reviewed" || !("review" in value)) return false;
  const review = (value as { review: unknown }).review;
  if (typeof review !== "object" || review === null) return false;
  const { status, rating, reason } = review as { status: unknown; rating: unknown; reason: unknown };
  return (
    REVIEW_STATUSES.some((known) => known === status) &&
    typeof rating === "number" &&
    (reason === null || REJECT_REASONS.some((known) => known === reason))
  );
}

/**
 * What the product page offers this visitor about reviewing (specs/017-product-reviews FR-003,
 * research R5). The prerendered page and visitors without JavaScript get a neutral note and a
 * link to the review page, which explains itself. After hydration: guests get a login link;
 * customers get "Write a review", their own review's status, or the "only customers who received
 * it" note, read from the status API for the session's user.
 */
export function ReviewPrompt({ productSlug }: { productSlug: string }) {
  const t = useTranslations("reviews");
  const locale = useLocale();
  const { data: session, isPending } = useSession();
  const userId = session?.user.id ?? null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    fetch(`/api/reviews/status?product=${encodeURIComponent(productSlug)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const body: unknown = response.ok ? await response.json() : null;
        setLoaded({ userId, answer: isAnswer(body) ? body : "failed" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ userId, answer: "failed" });
      });
    return () => controller.abort();
  }, [userId, productSlug]);

  const writeHref = `/reviews/${productSlug}`;
  const neutral = (
    <div data-slot="review-prompt" data-state="neutral" className="flex flex-col gap-2">
      <p className="text-muted-foreground">{t("prompt.neutral")}</p>
      <Link href={writeHref} className={LINK}>
        {t("prompt.neutralLink")}
        <PendingLinkIndicator />
      </Link>
    </div>
  );

  if (isPending) return neutral;

  if (!userId) {
    return (
      <div data-slot="review-prompt" data-state="guest" className="flex flex-col gap-2">
        <p className="text-muted-foreground">{t("prompt.guest")}</p>
        <Link
          href={{ pathname: "/login", query: { reason: "reviews", next: `/${locale}/products/${productSlug}` } }}
          className={LINK}
        >
          {t("prompt.guestLink")}
          <PendingLinkIndicator />
        </Link>
      </div>
    );
  }

  const answer = loaded?.userId === userId ? loaded.answer : null;
  if (answer === null) {
    return (
      <div data-slot="review-prompt" data-state="loading" aria-busy="true" className="flex flex-col gap-2">
        <span className="sr-only">{t("prompt.loading")}</span>
        <span aria-hidden="true" className="h-5 w-64 max-w-full animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
      </div>
    );
  }
  if (answer === "failed") return neutral;

  if (answer.state === "eligible") {
    return (
      <div data-slot="review-prompt" data-state="eligible" className="flex flex-col gap-2">
        <p className="text-foreground">{t("prompt.eligible")}</p>
        <Link href={writeHref} className={LINK}>
          {t("prompt.write")}
          <PendingLinkIndicator />
        </Link>
      </div>
    );
  }
  if (answer.state !== "reviewed") {
    return (
      <p data-slot="review-prompt" data-state="ineligible" className="text-muted-foreground">
        {t("prompt.ineligible")}
      </p>
    );
  }
  const { review } = answer;
  return (
    <div data-slot="review-prompt" data-state="reviewed" className="flex flex-col gap-2">
      <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
        {t("prompt.yourReview")} <ReviewStatusBadge status={review.status} />
      </p>
      <p className="text-sm text-muted-foreground">{t("prompt.yourRating", { count: review.rating })}</p>
      {review.status === "REJECTED" && review.reason ? (
        <p className="text-sm text-foreground">
          {t("reason.label", { reason: t(`reason.${rejectReasonKey(review.reason)}`) })}
        </p>
      ) : null}
      <Link href={writeHref} className={LINK}>
        {t("prompt.edit")}
        <PendingLinkIndicator />
      </Link>
    </div>
  );
}
