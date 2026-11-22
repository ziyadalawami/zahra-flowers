import { z } from "zod";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "@/lib/catalog/slug";

/** A product slug as the wishlist forms send it (specs/016-wishlist research R11). */
export const wishlistProductSlugSchema = z.string().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN);

/**
 * The product a guest chose before being sent to log in (`?wishlist=` and the login form's
 * hidden `wishlistProduct`, research R5). Never fails: anything invalid is dropped.
 */
export const pendingWishlistProductSchema = wishlistProductSlugSchema.optional().catch(undefined);
