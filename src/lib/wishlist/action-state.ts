/** Translation keys under `wishlist.errors` (specs/016-wishlist contracts/routes.md). */
export type WishlistErrorKey =
  | "productNotFound"
  | "wishlistFull"
  | "outOfStock"
  | "cartFull"
  | "limitReached"
  | "notSaved"
  | "unexpected";

/**
 * Result of every wishlist Server Action (contracts/routes.md "WishlistActionState").
 * Serializable, with message keys and product names only: never a price, a stock count or a
 * user id.
 */
export type WishlistActionState =
  | { status: "idle"; nonce?: undefined }
  | {
      status: "success";
      /** Unique per answer, so a repeated identical result still shows its notice. */
      nonce: string;
      kind: "saved" | "removed" | "moved";
      /** Whether the product is in the wishlist after the action. */
      saved: boolean;
      /** In the page's language; null when the product no longer exists. */
      productName: string | null;
      /** The cart's new total quantity, for moves; null otherwise. */
      totalQuantity: number | null;
    }
  | {
      status: "error";
      nonce: string;
      error: WishlistErrorKey;
      /** The saved state the heart should keep; null when unknown. */
      saved: boolean | null;
    };

export const INITIAL_WISHLIST_ACTION_STATE: WishlistActionState = { status: "idle" };
