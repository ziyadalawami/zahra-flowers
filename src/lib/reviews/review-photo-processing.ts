import "server-only";
import sharp from "sharp";
import { checkUploadedImage, SHARP_INPUT_OPTIONS } from "@/lib/admin/photo-processing";
import type { ReviewPhotoErrorKey } from "./action-state";
import {
  fitLongSide,
  isLargeEnough,
  MAX_REVIEW_PHOTO_BYTES,
  REVIEW_PHOTO_MAX_LONG_SIDE,
  REVIEW_THUMB_MAX_LONG_SIDE,
} from "./review-photo-rules";

export type ProcessedReviewPhoto =
  | {
      ok: true;
      bytes: Buffer;
      width: number;
      height: number;
      thumbBytes: Buffer;
      thumbWidth: number;
      thumbHeight: number;
    }
  | { ok: false; error: ReviewPhotoErrorKey };

/**
 * Checks and prepares a customer review photo (specs/017-product-reviews FR-005, FR-030,
 * research R8): the admin photo checks (size before decoding, content-based format, pixel
 * limit), a short side of at least 600 px, then two upright JPEGs with no metadata: the full
 * photo (long side at most 1600 px) and a thumbnail (at most 480 px). The aspect ratio is kept.
 */
export async function processReviewPhoto(buffer: Buffer): Promise<ProcessedReviewPhoto> {
  const checked = await checkUploadedImage(buffer, MAX_REVIEW_PHOTO_BYTES);
  if (!checked.ok) return checked;
  if (!isLargeEnough(checked.width, checked.height)) return { ok: false, error: "photoTooSmall" };

  const full = fitLongSide(checked.width, checked.height, REVIEW_PHOTO_MAX_LONG_SIDE);
  const thumb = fitLongSide(checked.width, checked.height, REVIEW_THUMB_MAX_LONG_SIDE);
  try {
    // sharp drops EXIF, GPS and other metadata unless asked to keep it.
    const [bytes, thumbBytes] = await Promise.all([
      sharp(buffer, SHARP_INPUT_OPTIONS)
        .rotate()
        .resize({ width: full.width, height: full.height, fit: "fill" })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer(),
      sharp(buffer, SHARP_INPUT_OPTIONS)
        .rotate()
        .resize({ width: thumb.width, height: thumb.height, fit: "fill" })
        .jpeg({ quality: 78, mozjpeg: true })
        .toBuffer(),
    ]);
    return {
      ok: true,
      bytes,
      width: full.width,
      height: full.height,
      thumbBytes,
      thumbWidth: thumb.width,
      thumbHeight: thumb.height,
    };
  } catch {
    return { ok: false, error: "photoUnreadable" };
  }
}
