/**
 * Review statuses and moderation rules (specs/017-product-reviews data-model.md "State
 * transitions", research R10). Pure, shared by the admin panel, the customer pages and the tests.
 */

export const REVIEW_STATUSES = ["PENDING", "PUBLISHED", "REJECTED"] as const;
export type ReviewStatusValue = (typeof REVIEW_STATUSES)[number];

export const REVIEW_PHOTO_STATES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type ReviewPhotoStateValue = (typeof REVIEW_PHOTO_STATES)[number];

export const REJECT_REASONS = [
  "CONTENT_RULES",
  "NOT_ABOUT_PRODUCT",
  "OFFENSIVE_LANGUAGE",
  "PERSONAL_INFORMATION",
  "SPAM",
] as const;
export type RejectReasonValue = (typeof REJECT_REASONS)[number];

export type ReviewStatusKey = "pending" | "published" | "rejected";
export type RejectReasonKey =
  | "contentRules"
  | "notAboutProduct"
  | "offensiveLanguage"
  | "personalInformation"
  | "spam";

const STATUS_KEYS: Record<ReviewStatusValue, ReviewStatusKey> = {
  PENDING: "pending",
  PUBLISHED: "published",
  REJECTED: "rejected",
};

const REASON_KEYS: Record<RejectReasonValue, RejectReasonKey> = {
  CONTENT_RULES: "contentRules",
  NOT_ABOUT_PRODUCT: "notAboutProduct",
  OFFENSIVE_LANGUAGE: "offensiveLanguage",
  PERSONAL_INFORMATION: "personalInformation",
  SPAM: "spam",
};

/** The camelCase message key for a status (`reviews.status.*`). */
export function reviewStatusKey(status: ReviewStatusValue): ReviewStatusKey {
  return STATUS_KEYS[status];
}

/** The camelCase message key for a reason (`reviews.reason.*`, `admin.reviews.reason.*`). */
export function rejectReasonKey(reason: RejectReasonValue): RejectReasonKey {
  return REASON_KEYS[reason];
}

export const MODERATION_INTENTS = ["publish", "reject", "takeDown", "updatePhotos"] as const;
export type ModerationIntent = (typeof MODERATION_INTENTS)[number];

export type PhotoDecision = "approve" | "reject";

export type ModerationEventValue = {
  action: "PUBLISHED" | "REJECTED" | "TAKEN_DOWN" | "PHOTO_APPROVED" | "PHOTO_REJECTED";
  reason?: RejectReasonValue;
  photoId?: string;
};

export type ModerationError = "transitionNotAllowed" | "photoDecisionMissing" | "reasonRequired";

export type ModerationOutcome =
  | {
      ok: true;
      nextStatus: ReviewStatusValue;
      /** The review entered or left PUBLISHED, so the product's rating must be recomputed. */
      publishedChanged: boolean;
      /** Public content changed: the catalog pages must be revalidated (research R3). */
      publicChanged: boolean;
      photoStates: { photoId: string; state: ReviewPhotoStateValue }[];
      events: ModerationEventValue[];
    }
  | { ok: false; error: ModerationError };

/** Which intents the admin form offers for a status (research R10). */
export function allowedIntents(status: ReviewStatusValue): ModerationIntent[] {
  switch (status) {
    case "PENDING":
      return ["publish", "reject"];
    case "PUBLISHED":
      return ["updatePhotos", "takeDown"];
    case "REJECTED":
      return ["publish"];
  }
}

/**
 * Decides a moderation request (FR-011, FR-012): publish needs a decision on every photo; reject
 * and take down need a reason; photo decisions can also change on a published review. Photo
 * events are written only for photos whose state actually changes.
 */
export function moderationOutcome({
  status,
  intent,
  photos,
  decisions,
  reason,
}: {
  status: ReviewStatusValue;
  intent: ModerationIntent;
  photos: readonly { id: string; state: ReviewPhotoStateValue }[];
  decisions: Readonly<Record<string, PhotoDecision>>;
  reason?: RejectReasonValue;
}): ModerationOutcome {
  if (!allowedIntents(status).includes(intent)) return { ok: false, error: "transitionNotAllowed" };

  if (intent === "reject" || intent === "takeDown") {
    if (!reason) return { ok: false, error: "reasonRequired" };
    return {
      ok: true,
      nextStatus: "REJECTED",
      publishedChanged: intent === "takeDown",
      publicChanged: intent === "takeDown",
      photoStates: [],
      events: [{ action: intent === "reject" ? "REJECTED" : "TAKEN_DOWN", reason }],
    };
  }

  // publish and updatePhotos: every photo needs a decision.
  if (photos.some((photo) => decisions[photo.id] === undefined)) {
    return { ok: false, error: "photoDecisionMissing" };
  }
  const photoStates = photos.map((photo) => ({
    photoId: photo.id,
    state: (decisions[photo.id] === "approve" ? "APPROVED" : "REJECTED") as ReviewPhotoStateValue,
  }));
  const changed = photoStates.filter((next, index) => next.state !== photos[index].state);
  const photoEvents: ModerationEventValue[] = changed.map((next) => ({
    action: next.state === "APPROVED" ? "PHOTO_APPROVED" : "PHOTO_REJECTED",
    photoId: next.photoId,
  }));

  if (intent === "publish") {
    return {
      ok: true,
      nextStatus: "PUBLISHED",
      publishedChanged: true,
      publicChanged: true,
      photoStates,
      events: [{ action: "PUBLISHED" }, ...photoEvents],
    };
  }
  return {
    ok: true,
    nextStatus: "PUBLISHED",
    publishedChanged: false,
    publicChanged: changed.length > 0,
    photoStates,
    events: photoEvents,
  };
}

/** A customer edit always returns the review to PENDING (FR-026, clarification Q1). */
export function afterCustomerEdit(status: ReviewStatusValue): { nextStatus: "PENDING"; wasPublished: boolean } {
  return { nextStatus: "PENDING", wasPublished: status === "PUBLISHED" };
}
