import "server-only";
import { cookies } from "next/headers";
import { mergeGuestCartIntoAccount } from "@/lib/cart/cart-store";
import { CART_TOKEN_COOKIE, readGuestToken } from "@/lib/cart/guest-token";
import { pendingWishlistProductSchema } from "@/lib/wishlist/schemas";
import { saveAfterLogin } from "@/lib/wishlist/wishlist-store";
import { describeError, logAuthEvent } from "./log";

/**
 * The steps every successful login takes, for the password login and the Google login alike
 * (specs/021-google-login FR-016).
 */

/**
 * Saves the product a guest chose with a heart before being sent here (specs/016-wishlist FR-008,
 * research R5). Best effort: an unknown product or any failure never fails the login. Returns
 * `"full"` when the wishlist had no room, so the page they return to can say so.
 */
export async function keepWishlistChoice(userId: string, value: unknown): Promise<"full" | null> {
  const slug = pendingWishlistProductSchema.parse(value);
  if (!slug) return null;
  const result = await saveAfterLogin(userId, slug);
  return !result.ok && result.error === "wishlistFull" ? "full" : null;
}

/**
 * Moves the guest cart into the account (specs/006-shopping-cart US4, FR-025, research R6). The
 * cookie is deleted only after a successful merge; if the merge fails, the login still succeeds
 * and the guest cart stays, so the next login can try again.
 */
export async function keepGuestCart(userId: string): Promise<void> {
  const cookieStore = await cookies();
  const token = readGuestToken(cookieStore);
  if (!token) return;
  try {
    await mergeGuestCartIntoAccount(userId, token);
    cookieStore.delete(CART_TOKEN_COOKIE);
  } catch (error) {
    logAuthEvent("cart merge failure", "failure", { userId, reason: describeError(error) });
  }
}
