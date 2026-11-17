/**
 * Product photo rules (specs/008-admin-panel FR-010, research R5). Pure: the browser preview,
 * the server processing and the tests share them.
 */

export const ACCEPTED_PHOTO_FORMATS = ["jpeg", "png", "webp"] as const;
export type AcceptedPhotoFormat = (typeof ACCEPTED_PHOTO_FORMATS)[number];

/** The file types the file picker offers. */
export const ACCEPTED_PHOTO_MIME_TYPES = "image/jpeg,image/png,image/webp";

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTO_MB = 10;
/** The largest upload a form post without JavaScript can carry (research R6). */
export const MAX_NO_SCRIPT_PHOTO_MB = 4;
export const MIN_PHOTO_WIDTH = 800;
export const MIN_PHOTO_HEIGHT = 1000;
export const MAX_OUTPUT_WIDTH = 1600;
export const MAX_OUTPUT_HEIGHT = 2000;
/** Uploads an admin may have that no product uses yet. */
export const MAX_PENDING_UPLOADS = 40;
export const PENDING_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;

export type CropBox = { left: number; top: number; width: number; height: number };

export function isAcceptedPhotoFormat(format: string | undefined): format is AcceptedPhotoFormat {
  return ACCEPTED_PHOTO_FORMATS.some((accepted) => accepted === format);
}

/** The largest centred 4:5 box inside a `width` × `height` image. */
export function cropBox(width: number, height: number): CropBox {
  if (width * 5 > height * 4) {
    const boxWidth = Math.floor((height * 4) / 5);
    return { left: Math.floor((width - boxWidth) / 2), top: 0, width: boxWidth, height };
  }
  const boxHeight = Math.floor((width * 5) / 4);
  return { left: 0, top: Math.floor((height - boxHeight) / 2), width, height: boxHeight };
}

/** The stored size for a crop box: the box itself, scaled down to at most 1600 × 2000. */
export function outputSize(box: Pick<CropBox, "width" | "height">): { width: number; height: number } {
  if (box.width <= MAX_OUTPUT_WIDTH && box.height <= MAX_OUTPUT_HEIGHT) {
    return { width: box.width, height: box.height };
  }
  return { width: MAX_OUTPUT_WIDTH, height: MAX_OUTPUT_HEIGHT };
}
