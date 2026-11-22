import { describeError } from "@/lib/auth/log";

/**
 * One-line JSON logs for the wishlist (specs/016-wishlist research R12). Only ids and short
 * reasons: never names or emails. Normal saves, removals and moves are not logged.
 */
export type WishlistEvent = "unexpected error" | "wishlist full" | "save after login failure";

type WishlistLogDetails = {
  userId?: string;
  productId?: string;
  reason?: string;
};

export function logWishlistEvent(
  event: WishlistEvent,
  outcome: "success" | "failure",
  details: WishlistLogDetails = {},
): void {
  const line = JSON.stringify({ scope: "wishlist", event, outcome, ...details });
  if (outcome === "failure") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export { describeError };
