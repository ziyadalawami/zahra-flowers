/** Translation keys under `cart.errors`. */
export type CartErrorKey = "invalidQuantity" | "productNotFound" | "cartFull" | "tooManyCarts" | "outOfStock" | "unexpected";

/**
 * Result of every cart Server Action (specs/006-shopping-cart contracts/routes.md). Serializable,
 * with message keys and product names only: never a price or a total amount.
 */
export type CartActionState =
  | { status: "idle"; nonce?: undefined }
  | {
      status: "success";
      /** Unique per answer, so a repeated identical result still shows its notice. */
      nonce: string;
      totalQuantity: number;
      /** `stockCapped`: the product's stock lowered the quantity (specs/011-product-inventory FR-010). */
      notice: "added" | "addedCapped" | "stockCapped" | "removed" | null;
      /** In the page's language. */
      productName: string | null;
      /** With `stockCapped`: how many are available, the quantity the line now has. */
      available?: number;
    }
  | {
      status: "error";
      nonce: string;
      error: CartErrorKey;
      /** Null when unknown. */
      totalQuantity: number | null;
    };

export const INITIAL_CART_ACTION_STATE: CartActionState = { status: "idle" };
