/**
 * Review rules (specs/017-product-reviews research R2, R11, R12). Pure: the server, the pages
 * and the unit tests share them.
 */

export const MIN_REVIEW_BODY = 10;
export const MAX_REVIEW_BODY = 2000;
/** New reviews and edits together, per customer (FR-009a, clarification Q3). */
export const MAX_REVIEW_SUBMISSIONS_PER_HOUR = 10;
export const REVIEW_SUBMISSION_WINDOW_MS = 60 * 60 * 1000;
/** Submission rows older than this are deleted opportunistically (research R11). */
export const REVIEW_SUBMISSION_RETENTION_MS = 24 * 60 * 60 * 1000;
/** Reviews shown on the product page and per page of "all reviews" (FR-020). */
export const REVIEWS_PER_PAGE = 10;
export const MAX_RATING = 5;

/** Trimmed and NFC-normalized, so lengths and comparisons are stable (research R12). */
export function normalizeReviewBody(text: string): string {
  return text.trim().normalize("NFC");
}

/** Length in Unicode code points, the unit FR-004's limits use (matches PostgreSQL char_length). */
export function reviewBodyLength(text: string): number {
  return [...text].length;
}

export type RatingSummaryView = {
  count: number;
  /** One decimal, rounded half up: 4.25 → 4.3 (FR-019). */
  average: number;
  /** The average to the nearest half star, for the star display. */
  stars: number;
};

/**
 * The summary shown on cards and product pages (FR-018, FR-019), from the product's published
 * review count and star total. Integer arithmetic where rounding is visible, so 17/4 shows 4.3.
 */
export function ratingSummary(sum: number, count: number): RatingSummaryView | null {
  if (count <= 0) return null;
  return {
    count,
    average: Math.floor((sum * 20 + count) / (2 * count)) / 10,
    stars: Math.round((sum * 2) / count) / 2,
  };
}

export type ReviewEligibility = "eligible" | "reviewed" | "ineligible";

/** FR-001, FR-002: one review per product, only after a Delivered order containing it. */
export function canReview({
  hasDeliveredOrder,
  hasReview,
}: {
  hasDeliveredOrder: boolean;
  hasReview: boolean;
}): ReviewEligibility {
  if (hasReview) return "reviewed";
  return hasDeliveredOrder ? "eligible" : "ineligible";
}

function firstGrapheme(word: string): string {
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  for (const { segment } of segmenter.segment(word)) return segment;
  return "";
}

/**
 * The public reviewer name (FR-021, research R12): the first name and the initial of the last
 * name ("Layla H.", "ليلى ح."), never the full name or email. One word is shown as it is.
 */
export function reviewerDisplayName(name: string): string {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0];
  return `${words[0]} ${firstGrapheme(words[words.length - 1])}.`;
}

export type SubmissionDecision = { ok: true } | { ok: false; error: "tooManySubmissions" };

/** FR-009a: at most 10 saves (new reviews and edits) in the last hour. */
export function decideReviewSubmission(countInWindow: number): SubmissionDecision {
  return countInWindow >= MAX_REVIEW_SUBMISSIONS_PER_HOUR ? { ok: false, error: "tooManySubmissions" } : { ok: true };
}
