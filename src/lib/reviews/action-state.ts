/** Translation keys under `reviews.errors` (specs/017-product-reviews contracts/routes.md). */
export type ReviewErrorKey =
  | "ratingRequired"
  | "bodyTooShort"
  | "bodyTooLong"
  | "tooManyPhotos"
  | "photoType"
  | "photoTooLarge"
  | "photoTooSmall"
  | "photoUnreadable"
  | "notEligible"
  | "tooManySubmissions"
  | "reviewChanged"
  | "saveFailed";

export type ReviewPhotoErrorKey = "photoType" | "photoTooLarge" | "photoTooSmall" | "photoUnreadable";

/**
 * Result of the review Server Actions (contracts/routes.md). Serializable: message keys and the
 * typed values only, so the form can come back after an error (FR-008). Successful saves and
 * deletes redirect instead of returning a state.
 */
export type ReviewActionState =
  | { status: "idle"; nonce?: undefined }
  | {
      status: "error";
      /** Unique per answer, so the form remounts and focus moves to the error summary. */
      nonce: string;
      /** A refusal for the whole form (not eligible, too many saves, changed, failed). */
      formError: ReviewErrorKey | null;
      fieldErrors: Partial<Record<"rating" | "body" | "photos", ReviewErrorKey>>;
      /** Problems with individual new photos, by their 1-based number among the chosen files. */
      photoErrors: { number: number; error: ReviewPhotoErrorKey }[];
      values: { rating: number | null; body: string };
    }
  | { status: "confirmDelete"; nonce: string };

export const INITIAL_REVIEW_ACTION_STATE: ReviewActionState = { status: "idle" };

export function reviewNonce(): string {
  return crypto.randomUUID();
}
