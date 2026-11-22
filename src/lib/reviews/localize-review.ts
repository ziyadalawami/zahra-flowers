import { reviewPhotoPath } from "./review-photo-rules";
import { reviewerDisplayName } from "./review-rules";
import type { RejectReasonValue, ReviewPhotoStateValue, ReviewStatusValue } from "./review-status";

/**
 * Review views for pages (specs/017-product-reviews research R4, R12, R14). Built from rows read
 * with `REVIEW_SELECT`, which never includes photo bytes. Display names are computed here, at
 * read time, so a name change shows on published reviews.
 */

/** The photo columns pages need: never `bytes` or `thumbBytes`. */
export const REVIEW_PHOTO_SELECT = {
  id: true,
  position: true,
  state: true,
  width: true,
  height: true,
  thumbWidth: true,
  thumbHeight: true,
} as const;

export const REVIEW_SELECT = {
  id: true,
  rating: true,
  body: true,
  status: true,
  rejectReason: true,
  submittedAt: true,
  publishedAt: true,
  version: true,
  user: { select: { name: true } },
} as const;

export type ReviewPhotoRow = {
  id: string;
  position: number;
  state: ReviewPhotoStateValue;
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
};

export type ReviewRow = {
  id: string;
  rating: number;
  body: string;
  status: ReviewStatusValue;
  rejectReason: RejectReasonValue | null;
  submittedAt: Date;
  publishedAt: Date | null;
  version: number;
  user: { name: string };
  photos: ReviewPhotoRow[];
};

export type ReviewPhotoView = {
  id: string;
  state: ReviewPhotoStateValue;
  fullPath: string;
  thumbPath: string;
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
};

/** A published review as shoppers see it (FR-021). */
export type ReviewView = {
  id: string;
  rating: number;
  body: string;
  displayName: string;
  /** ISO date-time; publication date for published reviews, else the submission date. */
  date: string;
  photos: ReviewPhotoView[];
};

/** The author's own review, with its status and every photo (FR-025, FR-028). */
export type OwnReviewView = ReviewView & {
  status: ReviewStatusValue;
  rejectReason: RejectReasonValue | null;
  /** ISO; sent back with edits so another tab's edit is detected (spec edge cases). */
  submittedAt: string;
};

export function localizeReviewPhoto(photo: ReviewPhotoRow): ReviewPhotoView {
  return {
    id: photo.id,
    state: photo.state,
    fullPath: reviewPhotoPath(photo.id),
    thumbPath: reviewPhotoPath(photo.id, { thumb: true }),
    width: photo.width,
    height: photo.height,
    thumbWidth: photo.thumbWidth,
    thumbHeight: photo.thumbHeight,
  };
}

/** For public pages: callers must have read only published reviews and approved photos. */
export function toReviewView(row: ReviewRow): ReviewView {
  return {
    id: row.id,
    rating: row.rating,
    body: row.body,
    displayName: reviewerDisplayName(row.user.name),
    date: (row.publishedAt ?? row.submittedAt).toISOString(),
    photos: [...row.photos].sort((a, b) => a.position - b.position).map(localizeReviewPhoto),
  };
}

export function toOwnReviewView(row: ReviewRow): OwnReviewView {
  return {
    ...toReviewView(row),
    status: row.status,
    rejectReason: row.rejectReason,
    submittedAt: row.submittedAt.toISOString(),
  };
}

/** The product columns review pages read (main photo only). */
export const REVIEW_PRODUCT_SELECT = {
  id: true,
  slug: true,
  nameEn: true,
  nameAr: true,
  images: { where: { position: 1 }, select: { path: true, altEn: true, altAr: true } },
} as const;
