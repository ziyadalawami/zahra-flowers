import { describe, expect, it } from "vitest";
import {
  ACCEPTED_PHOTO_FORMATS,
  cropBox,
  MAX_PENDING_UPLOADS,
  MAX_PHOTO_BYTES,
  MIN_PHOTO_HEIGHT,
  MIN_PHOTO_WIDTH,
  outputSize,
} from "@/lib/admin/photo-rules";

// specs/008-admin-panel FR-010, research R5.

function ratioIsFourFive({ width, height }: { width: number; height: number }): boolean {
  return Math.abs(width * 5 - height * 4) <= 5;
}

describe("photo rules", () => {
  it("has the documented limits and formats", () => {
    expect(MAX_PHOTO_BYTES).toBe(10 * 1024 * 1024);
    expect(MIN_PHOTO_WIDTH).toBe(800);
    expect(MIN_PHOTO_HEIGHT).toBe(1000);
    expect(MAX_PENDING_UPLOADS).toBe(40);
    expect([...ACCEPTED_PHOTO_FORMATS]).toEqual(["jpeg", "png", "webp"]);
  });

  it("keeps a 4:5 image whole", () => {
    expect(cropBox(1600, 2000)).toEqual({ left: 0, top: 0, width: 1600, height: 2000 });
  });

  it("crops a square image to a centred 4:5 box", () => {
    expect(cropBox(1000, 1000)).toEqual({ left: 100, top: 0, width: 800, height: 1000 });
  });

  it("crops a landscape image to a centred 4:5 box", () => {
    expect(cropBox(2000, 1000)).toEqual({ left: 600, top: 0, width: 800, height: 1000 });
  });

  it("crops a tall image top and bottom", () => {
    expect(cropBox(1000, 2000)).toEqual({ left: 0, top: 375, width: 1000, height: 1250 });
  });

  it("caps the output at 1600 × 2000 and keeps 4:5 within a pixel", () => {
    expect(outputSize(cropBox(4000, 6000))).toEqual({ width: 1600, height: 2000 });
    expect(outputSize(cropBox(1000, 1000))).toEqual({ width: 800, height: 1000 });
    for (const [width, height] of [
      [1234, 1777],
      [3001, 2999],
      [801, 1003],
    ]) {
      const box = cropBox(width, height);
      expect(ratioIsFourFive(box), `${width}x${height}`).toBe(true);
      const size = outputSize(box);
      expect(size.width).toBeLessThanOrEqual(1600);
      expect(size.height).toBeLessThanOrEqual(2000);
      expect(ratioIsFourFive(size), `${width}x${height}`).toBe(true);
    }
  });
});
