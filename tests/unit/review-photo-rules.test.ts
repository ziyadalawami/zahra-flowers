import { describe, expect, it } from "vitest";
import {
  MAX_REVIEW_PHOTOS,
  MAX_REVIEW_PHOTO_BYTES,
  fitLongSide,
  isLargeEnough,
  parseReviewPhotoFile,
  reviewPhotoPath,
} from "@/lib/reviews/review-photo-rules";

describe("review photo limits (specs/017-product-reviews FR-004, FR-005)", () => {
  it("allows 4 photos of up to 8 MB", () => {
    expect(MAX_REVIEW_PHOTOS).toBe(4);
    expect(MAX_REVIEW_PHOTO_BYTES).toBe(8 * 1024 * 1024);
  });

  it("needs at least 600 px on the short side", () => {
    expect(isLargeEnough(600, 900)).toBe(true);
    expect(isLargeEnough(900, 599)).toBe(false);
  });
});

describe("fitLongSide (research R8)", () => {
  it("scales portrait and landscape images down, keeping the ratio", () => {
    expect(fitLongSide(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitLongSide(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitLongSide(1200, 1600, 480)).toEqual({ width: 360, height: 480 });
  });

  it("never enlarges", () => {
    expect(fitLongSide(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});

describe("photo paths (contracts/routes.md)", () => {
  const id = "clx0abcdefghijklmnopqrst";

  it("builds and parses full and thumbnail paths", () => {
    expect(reviewPhotoPath(id)).toBe(`/media/reviews/${id}.jpg`);
    expect(reviewPhotoPath(id, { thumb: true })).toBe(`/media/reviews/${id}-thumb.jpg`);
    expect(parseReviewPhotoFile(`${id}.jpg`)).toEqual({ id, thumb: false });
    expect(parseReviewPhotoFile(`${id}-thumb.jpg`)).toEqual({ id, thumb: true });
  });

  it("refuses anything else", () => {
    expect(parseReviewPhotoFile("../secret.jpg")).toBeNull();
    expect(parseReviewPhotoFile(`${id}.png`)).toBeNull();
    expect(parseReviewPhotoFile(`${id.toUpperCase()}.jpg`)).toBeNull();
  });
});
