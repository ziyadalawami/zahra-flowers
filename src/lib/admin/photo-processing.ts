import "server-only";
import sharp, { type Metadata } from "sharp";
import {
  cropBox,
  isAcceptedPhotoFormat,
  MAX_PHOTO_BYTES,
  MIN_PHOTO_HEIGHT,
  MIN_PHOTO_WIDTH,
  outputSize,
} from "./photo-rules";

export type PhotoError = "photoType" | "photoTooLarge" | "photoTooSmall" | "photoUnreadable";

export type ProcessedPhoto =
  | { ok: true; bytes: Buffer; width: number; height: number }
  | { ok: false; error: PhotoError };

/** Refuses images that would take too much memory to decode (a "decompression bomb"). */
const LIMIT_INPUT_PIXELS = 50_000_000;

/** sharp input options shared by every upload: the pixel limit and no animation. */
export const SHARP_INPUT_OPTIONS = { limitInputPixels: LIMIT_INPUT_PIXELS, animated: false } as const;

export type CheckedImage =
  | { ok: true; width: number; height: number }
  | { ok: false; error: Exclude<PhotoError, "photoTooSmall"> };

/**
 * The checks every uploaded photo goes through before it is decoded in full (specs/008-admin-panel
 * research R5, reused by specs/017-product-reviews research R8): the byte size first, then the
 * format from the content (never the file name or type), a single frame, and the upright size
 * from the EXIF orientation.
 */
export async function checkUploadedImage(buffer: Buffer, maxBytes: number): Promise<CheckedImage> {
  if (buffer.byteLength > maxBytes) return { ok: false, error: "photoTooLarge" };
  if (buffer.byteLength === 0) return { ok: false, error: "photoUnreadable" };
  let metadata: Metadata;
  try {
    metadata = await sharp(buffer, SHARP_INPUT_OPTIONS).metadata();
  } catch {
    return { ok: false, error: "photoUnreadable" };
  }
  if (!isAcceptedPhotoFormat(metadata.format) || (metadata.pages ?? 1) > 1) {
    return { ok: false, error: "photoType" };
  }
  const { width, height } = metadata.autoOrient;
  return { ok: true, width, height };
}

/**
 * Checks and prepares an uploaded product photo (specs/008-admin-panel FR-010, research R5):
 * the size is checked before decoding; the format comes from the content, never the file name
 * or type; the image is turned upright from its EXIF orientation before the size check, cropped
 * to a centred 4:5 box, scaled to at most 1600 × 2000 and saved as JPEG without any metadata
 * (no EXIF or GPS: sharp drops it unless `withMetadata` or `keepMetadata` is called).
 */
export async function processProductPhoto(buffer: Buffer): Promise<ProcessedPhoto> {
  const checked = await checkUploadedImage(buffer, MAX_PHOTO_BYTES);
  if (!checked.ok) return checked;
  const { width, height } = checked;
  if (width < MIN_PHOTO_WIDTH || height < MIN_PHOTO_HEIGHT) return { ok: false, error: "photoTooSmall" };

  const size = outputSize(cropBox(width, height));
  try {
    const bytes = await sharp(buffer, SHARP_INPUT_OPTIONS)
      .rotate()
      .resize({ width: size.width, height: size.height, fit: "cover", position: "centre", withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    return { ok: true, bytes, width: size.width, height: size.height };
  } catch {
    return { ok: false, error: "photoUnreadable" };
  }
}
