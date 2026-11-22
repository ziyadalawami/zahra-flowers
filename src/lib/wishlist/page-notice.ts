import { z } from "zod";
import type { WishlistErrorKey } from "./action-state";

/**
 * The result a plain (no-JavaScript) form post on the wishlist page carries back in the address
 * (`/wishlist?notice=moved&product=<slug>`, specs/016-wishlist research R6, FR-016). Hydrated
 * forms get their answer as action state and show the shared notice instead.
 */
export const WISHLIST_PAGE_NOTICES = [
  "moved",
  "removed",
  "productNotFound",
  "wishlistFull",
  "outOfStock",
  "cartFull",
  "limitReached",
  "notSaved",
  "unexpected",
] as const satisfies readonly ("moved" | "removed" | WishlistErrorKey)[];

export type WishlistPageNotice = (typeof WISHLIST_PAGE_NOTICES)[number];

export const wishlistPageNoticeSchema = z.enum(WISHLIST_PAGE_NOTICES).optional().catch(undefined);
