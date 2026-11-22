import { describeError } from "@/lib/auth/log";

/**
 * One-line JSON logs for reviews (specs/017-product-reviews FR-031). Only ids and short reasons:
 * never review text, names, emails or photo contents.
 */
export type ReviewEvent =
  | "review saved"
  | "review refused"
  | "review deleted"
  | "review moderated"
  | "moderation refused"
  | "unexpected error";

type ReviewLogDetails = {
  userId?: string;
  adminId?: string;
  reviewId?: string;
  productId?: string;
  reason?: string;
};

export function logReviewEvent(
  event: ReviewEvent,
  outcome: "success" | "failure",
  details: ReviewLogDetails = {},
): void {
  const line = JSON.stringify({ scope: "reviews", event, outcome, ...details });
  if (outcome === "failure") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export { describeError };
