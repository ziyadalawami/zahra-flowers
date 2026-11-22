/**
 * Pure wishlist rules (specs/016-wishlist research R8, FR-019, FR-027). No database, no Next:
 * the store and the actions apply them, and tests/unit/wishlist-rules.test.ts covers them.
 */

/** The most products one customer can save (FR-019). A protective limit, not a stock rule. */
export const MAX_WISHLIST_ITEMS = 100;

export type SaveDecision = "alreadySaved" | "full" | "insert";

/**
 * What saving a product does. A product already saved is never refused, even with a full
 * wishlist: saving it again simply confirms it (spec edge cases).
 */
export function decideSave({ alreadySaved, count }: { alreadySaved: boolean; count: number }): SaveDecision {
  if (alreadySaved) return "alreadySaved";
  return count >= MAX_WISHLIST_ITEMS ? "full" : "insert";
}

/** The cart's answer to adding one unit, as `addItemInTx` reports it (research R7). */
export type CartAddOutcome =
  | { ok: false; error: "productNotFound" | "cartFull" | "tooManyCarts" | "outOfStock" }
  | { ok: true; previousQuantity: number; quantity: number };

export type MoveOutcome = "ok" | "outOfStock" | "cartFull" | "limitReached" | "productNotFound";

/**
 * Whether "Move to cart" may remove the product from the wishlist (FR-012, FR-013). Only a unit
 * actually added counts: the cart's upsert never lowers a line, so an unchanged quantity means
 * the line was already at the per-product limit or at the stock.
 */
export function classifyMove(result: CartAddOutcome): MoveOutcome {
  if (!result.ok) {
    // A user's cart has no creation limit; treat it as a full cart should it ever happen.
    return result.error === "tooManyCarts" ? "cartFull" : result.error;
  }
  return result.quantity > result.previousQuantity ? "ok" : "limitReached";
}

/**
 * The login redirect target after a save that found the wishlist full (research R5): `next` with
 * `wishlist=full` added, keeping its query and hash. Anything else returns `next` unchanged.
 */
export function wishlistReturnUrl(next: string, outcome: "full" | null): string {
  if (outcome !== "full") return next;
  const hashIndex = next.indexOf("#");
  const beforeHash = hashIndex === -1 ? next : next.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : next.slice(hashIndex);
  const separator = beforeHash.includes("?") ? "&" : "?";
  return `${beforeHash}${separator}wishlist=full${hash}`;
}

/** The query parameter `wishlistReturnUrl` adds, read once by `WishlistProvider`. */
export const WISHLIST_NOTICE_PARAM = "wishlist";
