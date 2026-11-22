"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { saveReviewAction } from "@/app/[locale]/reviews/actions";
import { AccountFormError, AccountSubmitButton } from "@/components/account/account-form-parts";
import { Textarea } from "@/components/ui/textarea";
import {
  INITIAL_REVIEW_ACTION_STATE,
  type ReviewActionState,
  type ReviewErrorKey,
} from "@/lib/reviews/action-state";
import type { ReviewPhotoView } from "@/lib/reviews/localize-review";
import { MAX_REVIEW_PHOTO_MB, MAX_REVIEW_PHOTOS, MIN_REVIEW_PHOTO_SHORT_SIDE } from "@/lib/reviews/review-photo-rules";
import { MAX_REVIEW_BODY, MIN_REVIEW_BODY, reviewBodyLength } from "@/lib/reviews/review-rules";
import { RatingInput } from "./rating-input";
import { ReviewPhotoPicker } from "./review-photo-picker";

type ReviewFormProps = {
  productSlug: string;
  /** The reviewer's display name (for photo alt text). */
  displayName: string;
  /** The existing review, when editing. */
  existing: { rating: number; body: string; submittedAt: string; photos: readonly ReviewPhotoView[] } | null;
};

const BODY_ID = "review-body";

/**
 * Writing or editing a review (specs/017-product-reviews US1, FR-004 to FR-009, contracts/ui-reviews.md
 * "ReviewForm"). The action goes straight to `useActionState` with the locale and product in hidden
 * fields, so the form works without JavaScript. After an error the form remounts with the typed
 * rating and text, and focus moves to the summary.
 */
export function ReviewForm({ productSlug, displayName, existing }: ReviewFormProps) {
  const t = useTranslations("reviews");
  const locale = useLocale();
  const [state, formAction] = useActionState<ReviewActionState, FormData>(saveReviewAction, INITIAL_REVIEW_ACTION_STATE);
  const errorState = state.status === "error" ? state : null;
  const values = errorState?.values ?? { rating: existing?.rating ?? null, body: existing?.body ?? "" };
  function errorText(key: ReviewErrorKey | undefined | null): string | null {
    switch (key) {
      case undefined:
      case null:
        return null;
      case "bodyTooShort":
        return t("errors.bodyTooShort", { min: MIN_REVIEW_BODY });
      case "bodyTooLong":
        return t("errors.bodyTooLong", { max: MAX_REVIEW_BODY });
      case "tooManyPhotos":
        return t("errors.tooManyPhotos", { max: MAX_REVIEW_PHOTOS });
      case "photoTooLarge":
        return t("errors.photoTooLarge", { mb: MAX_REVIEW_PHOTO_MB });
      case "photoTooSmall":
        return t("errors.photoTooSmall", { px: MIN_REVIEW_PHOTO_SHORT_SIDE });
      default:
        return t(`errors.${key}`);
    }
  }

  const fieldErrors = errorState?.fieldErrors ?? {};
  const photoErrors = (errorState?.photoErrors ?? []).map((item) =>
    t("form.photoError", { number: item.number, message: errorText(item.error) ?? "" }),
  );
  const hasFieldErrors = Object.keys(fieldErrors).length > 0 || photoErrors.length > 0;
  const bodyError = errorText(fieldErrors.body);

  return (
    <form
      key={state.nonce ?? "initial"}
      action={formAction}
      noValidate
      encType="multipart/form-data"
      data-slot="review-form"
      className="flex flex-col gap-6"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="productSlug" value={productSlug} />
      {existing ? <input type="hidden" name="expectedSubmittedAt" value={existing.submittedAt} /> : null}

      {errorState && (errorState.formError || hasFieldErrors) ? (
        <AccountFormError focusKey={state.nonce}>
          {errorState.formError ? errorText(errorState.formError) : t("form.errorSummary")}
        </AccountFormError>
      ) : null}

      <RatingInput defaultValue={values.rating} error={errorText(fieldErrors.rating)} />

      <BodyField defaultValue={values.body} error={bodyError} />

      <ReviewPhotoPicker
        kept={existing?.photos ?? []}
        name={displayName}
        error={errorText(fieldErrors.photos)}
        photoErrors={photoErrors}
      />

      {existing ? <p className="text-sm text-muted-foreground">{t("form.editNote")}</p> : null}

      <AccountSubmitButton label={existing ? t("form.submitEdit") : t("form.submit")} pendingLabel={t("form.pending")} />
    </form>
  );
}

/** The text with its hint and a live count; remounts with the form, so the count starts fresh. */
function BodyField({ defaultValue, error }: { defaultValue: string; error: string | null }) {
  const t = useTranslations("reviews.form");
  const [length, setLength] = useState(() => reviewBodyLength(defaultValue));
  const hintId = `${BODY_ID}-hint`;
  const errorId = `${BODY_ID}-error`;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={BODY_ID} className="text-sm font-medium text-foreground">
        {t("bodyLabel")}
      </label>
      <p id={hintId} className="text-sm text-muted-foreground">
        {t("bodyHint", { min: MIN_REVIEW_BODY, max: MAX_REVIEW_BODY })}
      </p>
      <Textarea
        id={BODY_ID}
        name="body"
        dir="auto"
        rows={6}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, error ? errorId : null].filter(Boolean).join(" ")}
        onChange={(event) => setLength(reviewBodyLength(event.target.value))}
      />
      <p className={`self-end text-sm tabular-nums ${length > MAX_REVIEW_BODY ? "text-destructive" : "text-muted-foreground"}`}>
        <bdi dir="ltr">{t("count", { count: length, max: MAX_REVIEW_BODY })}</bdi>
      </p>
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
