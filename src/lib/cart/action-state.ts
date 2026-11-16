/** Translation keys under `cart.errors`. */
export type CartErrorKey = "invalidQuantity" | "productNotFound" | "cartFull" | "tooManyCarts" | "unexpected";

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
      notice: "added" | "addedCapped" | "removed" | null;
      /** In the page's language. */
      productName: string | null;
    }
  | {
      status: "error";
      nonce: string;
      error: CartErrorKey;
      /** Null when unknown. */
      totalQuantity: number | null;
    };

export const INITIAL_CART_ACTION_STATE: CartActionState = { status: "idle" };
