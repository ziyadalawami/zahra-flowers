import { describe, expect, it } from "vitest";
import {
  MAX_REVIEW_SUBMISSIONS_PER_HOUR,
  canReview,
  decideReviewSubmission,
  normalizeReviewBody,
  ratingSummary,
  reviewBodyLength,
  reviewerDisplayName,
} from "@/lib/reviews/review-rules";

describe("ratingSummary (specs/017-product-reviews FR-018, FR-019, research R2)", () => {
  it("is null without published reviews", () => {
    expect(ratingSummary(0, 0)).toBeNull();
  });

  it("averages to one decimal, half up", () => {
    expect(ratingSummary(13, 3)).toEqual({ count: 3, average: 4.3, stars: 4.5 });
    expect(ratingSummary(17, 4)).toEqual({ count: 4, average: 4.3, stars: 4.5 });
    expect(ratingSummary(87, 20)?.average).toBe(4.4);
  });

  it("handles single and extreme ratings", () => {
    expect(ratingSummary(1, 1)).toEqual({ count: 1, average: 1, stars: 1 });
    expect(ratingSummary(5, 1)).toEqual({ count: 1, average: 5, stars: 5 });
    expect(ratingSummary(4, 1)).toEqual({ count: 1, average: 4, stars: 4 });
  });

  it("rounds stars to the nearest half", () => {
    expect(ratingSummary(7, 2)?.stars).toBe(3.5);
    expect(ratingSummary(41, 10)?.stars).toBe(4);
    expect(ratingSummary(43, 10)?.stars).toBe(4.5);
  });
});

describe("review body (FR-004)", () => {
  it("trims and normalizes to NFC", () => {
    expect(normalizeReviewBody("  Café roses  ")).toBe("Café roses");
  });

  it("counts code points, so emoji and Arabic count once per character", () => {
    expect(reviewBodyLength("abc")).toBe(3);
    expect(reviewBodyLength("🌹🌹")).toBe(2);
    expect(reviewBodyLength("وردة")).toBe(4);
  });
});

describe("canReview (FR-001, FR-002)", () => {
  it("is reviewed whenever a review exists", () => {
    expect(canReview({ hasDeliveredOrder: true, hasReview: true })).toBe("reviewed");
    expect(canReview({ hasDeliveredOrder: false, hasReview: true })).toBe("reviewed");
  });

  it("needs a delivered order otherwise", () => {
    expect(canReview({ hasDeliveredOrder: true, hasReview: false })).toBe("eligible");
    expect(canReview({ hasDeliveredOrder: false, hasReview: false })).toBe("ineligible");
  });
});

describe("reviewerDisplayName (FR-021, research R12)", () => {
  it("shows the first name and the last name's initial", () => {
    expect(reviewerDisplayName("Layla Hassan")).toBe("Layla H.");
    expect(reviewerDisplayName("Layla Noor Hassan")).toBe("Layla H.");
    expect(reviewerDisplayName("ليلى حسن")).toBe("ليلى ح.");
  });

  it("keeps a single word and ignores extra spaces", () => {
    expect(reviewerDisplayName("Layla")).toBe("Layla");
    expect(reviewerDisplayName("  Layla   Hassan ")).toBe("Layla H.");
    expect(reviewerDisplayName("   ")).toBe("");
  });
});

describe("decideReviewSubmission (FR-009a)", () => {
  it("allows up to 10 saves an hour", () => {
    expect(MAX_REVIEW_SUBMISSIONS_PER_HOUR).toBe(10);
    expect(decideReviewSubmission(0)).toEqual({ ok: true });
    expect(decideReviewSubmission(9)).toEqual({ ok: true });
  });

  it("refuses the 11th", () => {
    expect(decideReviewSubmission(10)).toEqual({ ok: false, error: "tooManySubmissions" });
    expect(decideReviewSubmission(25)).toEqual({ ok: false, error: "tooManySubmissions" });
  });
});
