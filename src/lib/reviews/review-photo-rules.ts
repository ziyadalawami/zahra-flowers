/**
 * Review photo rules (specs/017-product-reviews FR-005, research R8). Pure: the browser picker,
 * the server processing and the tests share them. Formats are the admin photo formats (008).
 */

export { ACCEPTED_PHOTO_FORMATS, ACCEPTED_PHOTO_MIME_TYPES, isAcceptedPhotoFormat } from "@/lib/admin/photo-rules";

export const MAX_REVIEW_PHOTOS = 4;
export const MAX_REVIEW_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_REVIEW_PHOTO_MB = 8;
/** What a form post without JavaScript can carry on the host, all photos together (research R8). */
export const MAX_NO_SCRIPT_REVIEW_PHOTOS_MB = 4;
export const MIN_REVIEW_PHOTO_SHORT_SIDE = 600;
export const REVIEW_PHOTO_MAX_LONG_SIDE = 1600;
export const REVIEW_THUMB_MAX_LONG_SIDE = 480;

/** Scales `width` × `height` down so the long side is at most `max`, keeping the aspect ratio. */
export function fitLongSide(width: number, height: number, max: number): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= max) return { width, height };
  const scale = max / long;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Whether an image is large enough: the short side must be at least 600 px. */
export function isLargeEnough(width: number, height: number): boolean {
  return Math.min(width, height) >= MIN_REVIEW_PHOTO_SHORT_SIDE;
}

/** The address of a review photo or its thumbnail (contracts/routes.md "Media route"). */
export function reviewPhotoPath(id: string, { thumb = false }: { thumb?: boolean } = {}): string {
  return `/media/reviews/${id}${thumb ? "-thumb" : ""}.jpg`;
}

/** A cuid optionally followed by `-thumb`, then `.jpg`. */
export const REVIEW_PHOTO_FILE_PATTERN = /^([a-z0-9]{20,40})(-thumb)?\.jpg$/;

export function parseReviewPhotoFile(file: string): { id: string; thumb: boolean } | null {
  const match = REVIEW_PHOTO_FILE_PATTERN.exec(file);
  return match ? { id: match[1], thumb: match[2] !== undefined } : null;
}
