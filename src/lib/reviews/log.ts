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
  | "owner not found"
  | "unexpected error";

type ReviewLogDetails = {
  userId?: string;
  /** The record a customer asked for that is missing or someone else's (specs/020 FR-035). */
  kind?: "review";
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
