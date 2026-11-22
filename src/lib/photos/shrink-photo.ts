/**
 * Checks a photo in the browser and shrinks it on a canvas before it is sent, so uploads stay
 * small (specs/008-admin-panel research R6, reused by specs/017-product-reviews research R8).
 * The server checks everything again. Browser-only: uses `createImageBitmap` and a canvas.
 */

export type ShrinkError = "photoType" | "photoTooLarge" | "photoTooSmall" | "photoUnreadable";

export type ShrinkResult = { ok: true; file: File; width: number; height: number } | { ok: false; error: ShrinkError };

type Box = { left: number; top: number; width: number; height: number };

export type ShrinkOptions = {
  /** Accepted MIME types, e.g. `["image/jpeg", "image/png", "image/webp"]`. */
  acceptedTypes: readonly string[];
  maxBytes: number;
  /** Whether the upright image is large enough. */
  isLargeEnough: (width: number, height: number) => boolean;
  /** The part of the image to keep and the size to draw it at. */
  layout: (width: number, height: number) => { source: Box; output: { width: number; height: number } };
  /** JPEG quality, 0–1. */
  quality: number;
};

export async function shrinkPhoto(file: File, options: ShrinkOptions): Promise<ShrinkResult> {
  if (!options.acceptedTypes.includes(file.type)) return { ok: false, error: "photoType" };
  if (file.size > options.maxBytes) return { ok: false, error: "photoTooLarge" };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, error: "photoUnreadable" };
  }
  try {
    if (!options.isLargeEnough(bitmap.width, bitmap.height)) return { ok: false, error: "photoTooSmall" };
    const { source, output } = options.layout(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = output.width;
    canvas.height = output.height;
    const context = canvas.getContext("2d");
    if (!context) return { ok: false, error: "photoUnreadable" };
    context.drawImage(bitmap, source.left, source.top, source.width, source.height, 0, 0, output.width, output.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", options.quality));
    if (!blob) return { ok: false, error: "photoUnreadable" };
    const name = file.name.replace(/\.[^.]*$/, "") || "photo";
    return {
      ok: true,
      file: new File([blob], `${name}.jpg`, { type: "image/jpeg" }),
      width: output.width,
      height: output.height,
    };
  } finally {
    bitmap.close();
  }
}
