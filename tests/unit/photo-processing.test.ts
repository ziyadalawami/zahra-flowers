import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { processProductPhoto } = await import("@/lib/admin/photo-processing");

// specs/008-admin-panel FR-010, research R5.

async function image(
  width: number,
  height: number,
  format: "jpeg" | "png" | "webp" | "gif",
  orientation?: number,
): Promise<Buffer> {
  let pipeline = sharp({ create: { width, height, channels: 3, background: { r: 200, g: 80, b: 120 } } });
  if (orientation) pipeline = pipeline.withMetadata({ orientation });
  return pipeline.toFormat(format).toBuffer();
}

async function expectFourFiveJpeg(output: Buffer, width: number, height: number) {
  const metadata = await sharp(output).metadata();
  expect(metadata.format).toBe("jpeg");
  expect(metadata.width).toBe(width);
  expect(metadata.height).toBe(height);
  expect(metadata.exif).toBeUndefined();
}

describe("processProductPhoto", () => {
  it("accepts JPEG, PNG and WebP of 1600 × 2000", async () => {
    for (const format of ["jpeg", "png", "webp"] as const) {
      const result = await processProductPhoto(await image(1600, 2000, format));
      expect(result.ok, format).toBe(true);
      if (result.ok) await expectFourFiveJpeg(result.bytes, 1600, 2000);
    }
  });

  it("refuses a GIF by its content", async () => {
    expect(await processProductPhoto(await image(1600, 2000, "gif"))).toEqual({ ok: false, error: "photoType" });
  });

  it("refuses bytes that are not an image", async () => {
    const noise = Buffer.from(Array.from({ length: 4096 }, (_, index) => (index * 7919) % 256));
    expect(await processProductPhoto(noise)).toEqual({ ok: false, error: "photoUnreadable" });
  });

  it("refuses a photo smaller than 800 × 1000", async () => {
    expect(await processProductPhoto(await image(700, 900, "png"))).toEqual({ ok: false, error: "photoTooSmall" });
  });

  it("refuses a file over 10 MB before decoding it", async () => {
    const big = Buffer.alloc(10 * 1024 * 1024 + 1);
    expect(await processProductPhoto(big)).toEqual({ ok: false, error: "photoTooLarge" });
  });

  it("crops square and landscape photos to a centred 4:5 JPEG", async () => {
    const square = await processProductPhoto(await image(1200, 1200, "png"));
    expect(square.ok).toBe(true);
    if (square.ok) await expectFourFiveJpeg(square.bytes, 960, 1200);
    const landscape = await processProductPhoto(await image(3000, 1500, "jpeg"));
    expect(landscape.ok).toBe(true);
    if (landscape.ok) await expectFourFiveJpeg(landscape.bytes, 1200, 1500);
  });

  it("turns a photo upright from its EXIF orientation before the size check", async () => {
    // Stored 1000 × 800 (too short), but orientation 6 means it is 800 × 1000 upright.
    const rotated = await image(1000, 800, "jpeg", 6);
    const result = await processProductPhoto(rotated);
    expect(result.ok).toBe(true);
    if (result.ok) await expectFourFiveJpeg(result.bytes, 800, 1000);
  });
});
