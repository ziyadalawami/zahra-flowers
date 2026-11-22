import { z } from "zod";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "@/lib/catalog/slug";
import type { ReviewErrorKey } from "./action-state";
import { MAX_REVIEW_PHOTOS } from "./review-photo-rules";
import { MAX_RATING, MAX_REVIEW_BODY, MIN_REVIEW_BODY, normalizeReviewBody, reviewBodyLength } from "./review-rules";
import { MODERATION_INTENTS, REJECT_REASONS, type PhotoDecision } from "./review-status";

/**
 * Inputs of the review Server Actions and pages (specs/017-product-reviews contracts/routes.md).
 * Error messages are translation keys under `reviews.errors` (or `admin.reviews.errors`).
 */

export const reviewProductSlugSchema = z.string().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN);

/** A cuid as the forms send ids. */
const idSchema = z.string().regex(/^[a-z0-9]{20,40}$/);

export const ratingSchema = z.coerce
  .number<unknown>({ error: "ratingRequired" satisfies ReviewErrorKey })
  .int("ratingRequired")
  .min(1, "ratingRequired")
  .max(MAX_RATING, "ratingRequired");

export const reviewBodySchema = z
  .string({ error: "bodyTooShort" satisfies ReviewErrorKey })
  .transform(normalizeReviewBody)
  .refine((body) => reviewBodyLength(body) >= MIN_REVIEW_BODY, { error: "bodyTooShort" satisfies ReviewErrorKey })
  .refine((body) => reviewBodyLength(body) <= MAX_REVIEW_BODY, { error: "bodyTooLong" satisfies ReviewErrorKey });

/** Reads the review form (FR-004). Files are checked and processed separately (research R8). */
export function parseReviewForm(formData: FormData) {
  // Every current photo is sent as `keepPhoto`; a ticked "Remove" box sends `removePhoto`
  // (a native checkbox, so removing works without JavaScript).
  const removed = new Set(formData.getAll("removePhoto").filter((value) => typeof value === "string"));
  const keepPhotoIds = formData
    .getAll("keepPhoto")
    .filter((value): value is string => typeof value === "string" && idSchema.safeParse(value).success)
    .filter((value) => !removed.has(value));
  const photos = formData
    .getAll("photos")
    .filter((value): value is File => typeof value === "object" && value !== null && "size" in value && value.size > 0);
  const expected = formData.get("expectedSubmittedAt");
  const expectedSubmittedAt =
    typeof expected === "string" && expected !== "" && !Number.isNaN(Date.parse(expected)) ? expected : null;

  const rating = ratingSchema.safeParse(formData.get("rating") ?? undefined);
  const body = reviewBodySchema.safeParse(formData.get("body") ?? "");
  const fieldErrors: Partial<Record<"rating" | "body" | "photos", ReviewErrorKey>> = {};
  if (!rating.success) fieldErrors.rating = "ratingRequired";
  if (!body.success) fieldErrors.body = (body.error.issues[0]?.message as ReviewErrorKey | undefined) ?? "bodyTooShort";
  if (keepPhotoIds.length + photos.length > MAX_REVIEW_PHOTOS) fieldErrors.photos = "tooManyPhotos";

  const rawRating = Number(formData.get("rating"));
  const rawBody = formData.get("body");
  return {
    rating: rating.success ? rating.data : null,
    body: body.success ? body.data : null,
    keepPhotoIds,
    photos,
    expectedSubmittedAt,
    fieldErrors,
    /** The typed values, echoed back after an error (FR-008). */
    values: {
      rating: Number.isInteger(rawRating) && rawRating >= 1 && rawRating <= MAX_RATING ? rawRating : null,
      body: typeof rawBody === "string" ? rawBody : "",
    },
  };
}

export const deleteReviewSchema = z.object({
  reviewId: idSchema,
  intent: z.enum(["review", "confirm", "keep"]),
});

export const moderationIntentSchema = z.enum(MODERATION_INTENTS);
export const rejectReasonSchema = z.enum(REJECT_REASONS);

/** The admin moderation form (research R10): `photo[<id>]` radios become a decision map. */
export function parseModerationForm(formData: FormData) {
  const reviewId = idSchema.safeParse(formData.get("reviewId"));
  const intent = moderationIntentSchema.safeParse(formData.get("intent"));
  const version = z.coerce.number<unknown>().int().positive().safeParse(formData.get("expectedVersion"));
  const reasonValue = formData.get("reason");
  const reason = rejectReasonSchema.safeParse(reasonValue === "" ? undefined : reasonValue);
  const decisions: Record<string, PhotoDecision> = {};
  for (const [key, value] of formData.entries()) {
    const match = /^photo\[([a-z0-9]{20,40})\]$/.exec(key);
    if (match && (value === "approve" || value === "reject")) decisions[match[1]] = value;
  }
  if (!reviewId.success || !intent.success || !version.success) return null;
  return {
    reviewId: reviewId.data,
    intent: intent.data,
    expectedVersion: version.data,
    reason: reason.success ? reason.data : undefined,
    decisions,
  };
}

export const ADMIN_REVIEW_TABS = ["pending", "published", "rejected"] as const;
export type AdminReviewTab = (typeof ADMIN_REVIEW_TABS)[number];

/** `/admin/reviews` search params; invalid values are ignored (contracts/routes.md). */
export function parseAdminReviewQuery(params: Record<string, string | string[] | undefined>): {
  tab: AdminReviewTab;
  page: number;
} {
  const tabValue = typeof params.status === "string" ? params.status : undefined;
  const tab = ADMIN_REVIEW_TABS.find((value) => value === tabValue) ?? "pending";
  const pageValue = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isSafeInteger(pageValue) && pageValue >= 1 ? pageValue : 1;
  return { tab, page };
}
