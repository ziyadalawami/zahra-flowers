"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, type Ref } from "react";
import { deleteReviewAction } from "@/app/[locale]/reviews/actions";
import { AccountSubmitButton } from "@/components/account/account-form-parts";
import { INITIAL_REVIEW_ACTION_STATE, type ReviewActionState } from "@/lib/reviews/action-state";

/**
 * Deleting one's own review takes two steps (specs/017-product-reviews FR-027, contracts/ui-reviews.md
 * "DeleteReviewForm"), with and without JavaScript: `intent=review` answers `confirmDelete`, which
 * shows the question with "Delete review" (`intent=confirm`) and "Keep it" (`intent=keep`). The
 * question takes focus when it appears.
 */
export function DeleteReviewForm({ reviewId }: { reviewId: string }) {
  const t = useTranslations("reviews.delete");
  const locale = useLocale();
  const [state, formAction] = useActionState<ReviewActionState, FormData>(deleteReviewAction, INITIAL_REVIEW_ACTION_STATE);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const confirming = state.status === "confirmDelete";

  useEffect(() => {
    if (confirming) questionRef.current?.focus();
  }, [confirming, state.nonce]);

  if (confirming) {
    return (
      <ConfirmStep key={state.nonce} formAction={formAction} locale={locale} reviewId={reviewId} questionRef={questionRef} />
    );
  }
  return (
    <form action={formAction} data-slot="delete-review-form">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="reviewId" value={reviewId} />
      <AccountSubmitButton
        label={t("button")}
        pendingLabel={t("pending")}
        name="intent"
        value="review"
        variant="ghost"
        size="default"
      />
    </form>
  );
}

function ConfirmStep({
  formAction,
  locale,
  reviewId,
  questionRef,
}: {
  formAction: (formData: FormData) => void;
  locale: string;
  reviewId: string;
  questionRef: Ref<HTMLHeadingElement>;
}) {
  const t = useTranslations("reviews.delete");
  return (
    <form
      action={formAction}
      data-slot="delete-review-confirm"
      className="flex w-full flex-col gap-3 rounded-md border border-destructive/30 p-4"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="reviewId" value={reviewId} />
      <h3 ref={questionRef} tabIndex={-1} className="font-medium text-foreground">
        {t("confirmTitle")}
      </h3>
      <p role="alert" className="text-sm text-muted-foreground">
        {t("confirmBody")}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <AccountSubmitButton
          label={t("confirm")}
          pendingLabel={t("pending")}
          name="intent"
          value="confirm"
          variant="destructive"
          size="default"
        />
        <AccountSubmitButton label={t("keep")} pendingLabel={t("keep")} name="intent" value="keep" variant="outline" size="default" />
      </div>
    </form>
  );
}
