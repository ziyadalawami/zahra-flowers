"use client";

import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { moderateReviewAction, type ModerationActionData } from "@/app/[locale]/admin/reviews/actions";
import { INITIAL_ADMIN_ACTION_STATE, type AdminActionState } from "@/lib/admin/action-state";
import type { ReviewPhotoView } from "@/lib/reviews/localize-review";
import { allowedIntents, REJECT_REASONS, rejectReasonKey, type ReviewStatusValue } from "@/lib/reviews/review-status";
import { AdminNotice } from "./admin-notice";
import { SubmitButton } from "./submit-button";

type ModerationFormProps = {
  reviewId: string;
  version: number;
  status: ReviewStatusValue;
  photos: readonly ReviewPhotoView[];
};

type State = AdminActionState<ModerationActionData>;

/**
 * The staff decision on one review (specs/017-product-reviews FR-011 to FR-014, research R10,
 * contracts/ui-reviews.md "ModerationForm"): an approve/reject choice per photo, a reason, and
 * only the buttons the current status allows. Native controls, so it works without JavaScript.
 * The version is sent back, so a decision made on an outdated view is refused.
 */
export function ModerationForm({ reviewId, version, status, photos }: ModerationFormProps) {
  const t = useTranslations("admin.reviews");
  const locale = useLocale();
  const [state, formAction] = useActionState<State, FormData>(moderateReviewAction, INITIAL_ADMIN_ACTION_STATE);
  const noticeRef = useRef<HTMLDivElement>(null);
  const intents = allowedIntents(status);
  const needsReason = intents.includes("reject") || intents.includes("takeDown");
  const decidesPhotos = photos.length > 0 && (intents.includes("publish") || intents.includes("updatePhotos"));

  useEffect(() => {
    if (state.nonce) noticeRef.current?.focus();
  }, [state.nonce]);

  const notice = state.data?.notice;
  const error = state.data?.error ?? (state.status === "forbidden" ? "unexpected" : undefined);

  return (
    <form
      key={`${state.nonce ?? "initial"}-${version}`}
      action={formAction}
      data-slot="moderation-form"
      className="flex flex-col gap-6 rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="reviewId" value={reviewId} />
      <input type="hidden" name="expectedVersion" value={version} />

      {notice ? (
        <AdminNotice ref={noticeRef} tone="success">
          {t(`notice.${notice}`)}
        </AdminNotice>
      ) : null}
      {error ? (
        <AdminNotice ref={noticeRef} tone="error">
          {t(`errors.${error}`)}
        </AdminNotice>
      ) : null}

      {decidesPhotos ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{t("photoHint")}</p>
          <ul className="grid gap-4 sm:grid-cols-2">
            {photos.map((photo, index) => {
              const preset = photo.state === "APPROVED" ? "approve" : photo.state === "REJECTED" ? "reject" : undefined;
              return (
                <li key={photo.id}>
                  <fieldset data-slot="moderation-photo" className="flex gap-3 rounded-md border border-border p-3">
                    <legend className="px-1 text-sm font-medium text-foreground">{t("photoLegend", { number: index + 1 })}</legend>
                    <a
                      href={photo.fullPath}
                      target="_blank"
                      rel="noopener"
                      className="shrink-0 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <Image
                        src={photo.thumbPath}
                        alt={t("photoLegend", { number: index + 1 })}
                        width={photo.thumbWidth}
                        height={photo.thumbHeight}
                        unoptimized
                        className="size-24 rounded-sm object-cover"
                      />
                    </a>
                    <div className="flex flex-col justify-center gap-1">
                      {(["approve", "reject"] as const).map((decision) => (
                        <label key={decision} className="flex min-h-11 items-center gap-2 text-foreground">
                          <input
                            type="radio"
                            name={`photo[${photo.id}]`}
                            value={decision}
                            defaultChecked={status !== "PENDING" && preset === decision}
                            className="size-4 accent-primary"
                          />
                          {decision === "approve" ? t("photoApprove") : t("photoReject")}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {needsReason ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="moderation-reason" className="text-sm font-medium text-foreground">
            {t("reasonLabel")}
          </label>
          <select
            id="moderation-reason"
            name="reason"
            defaultValue=""
            className="min-h-11 w-full rounded-lg border border-input bg-card px-3 text-foreground focus-visible:border-primary focus-visible:outline-none sm:w-auto"
          >
            <option value="">{t("reasonPlaceholder")}</option>
            {REJECT_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {t(`reason.${rejectReasonKey(reason)}`)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {intents.map((intent) => (
          <SubmitButton
            key={intent}
            name="intent"
            value={intent}
            variant={intent === "reject" || intent === "takeDown" ? "outline" : "default"}
            pendingLabel={t("pending")}
            className="w-full sm:w-auto"
          >
            {t(intent)}
          </SubmitButton>
        ))}
      </div>
    </form>
  );
}
