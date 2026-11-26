"use server";

import { cookies, headers } from "next/headers";
import { auth } from "@/lib/auth/auth";
import { formText, parseActionLocale, unexpectedErrorState, withNonce } from "@/lib/auth/action-helpers";
import type { ActionState } from "@/lib/auth/action-state";
import { mapLoginError } from "@/lib/auth/error-mapping";
import { describeError, logAuthEvent } from "@/lib/auth/log";
import { splitLocalePath } from "@/lib/auth/safe-return-path";
import { formDataToObject, loginSchema, returnPathSchema, toFieldErrors } from "@/lib/auth/schemas";
import { checkLogin, emailKey, getClientIp, recordLoginFailure } from "@/lib/auth/throttle-store";
import { mergeGuestCartIntoAccount } from "@/lib/cart/cart-store";
import { CART_TOKEN_COOKIE, readGuestToken } from "@/lib/cart/guest-token";
import { pendingWishlistProductSchema } from "@/lib/wishlist/schemas";
import { saveAfterLogin } from "@/lib/wishlist/wishlist-store";
import { wishlistReturnUrl } from "@/lib/wishlist/wishlist-rules";

/**
 * Logs a verified user in (US2, FR-011–FR-016). Throttling runs before the password check
 * (research R6); only "wrong email or password" counts as a failure.
 * The locale comes in the hidden `locale` field, never through `.bind()` (specs/020 FR-036).
 */
export async function loginAction(previous: ActionState, formData: FormData): Promise<ActionState> {
  return withNonce(await logIn(formData.get("locale"), previous, formData));
}

async function logIn(
  localeInput: unknown,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const values = { email: formText(formData, "email") };
  const locale = parseActionLocale(localeInput);
  if (!locale) return { status: "error", formError: "unexpected", values };

  const parsed = loginSchema.safeParse(formDataToObject(formData, ["email", "password"]));
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  }
  const { email, password } = parsed.data;
  const returnPath = returnPathSchema(locale).parse(formData.get("next"));

  try {
    const requestHeaders = await headers();
    const ip = getClientIp(requestHeaders);

    const decision = await checkLogin(email, ip);
    if (!decision.allowed) {
      logAuthEvent("throttled", "failure", { emailKey: emailKey(email) });
      return {
        status: "error",
        formError: "tooManyAttempts",
        retryAfterSeconds: decision.retryAfterSeconds,
        values,
      };
    }

    // The session this login replaces, if any (specs/008-admin-panel research R2).
    const replaced = await auth.api.getSession({ headers: requestHeaders });

    let userId: string;
    try {
      const result = await auth.api.signInEmail({ body: { email, password }, headers: requestHeaders });
      userId = result.user.id;
    } catch (error) {
      const key = mapLoginError(error);
      if (key === "invalidCredentials") {
        await recordLoginFailure(email, ip);
        logAuthEvent("login failure", "failure", { emailKey: emailKey(email) });
        return { status: "error", formError: "invalidCredentials", values };
      }
      if (key === "emailNotVerified") {
        return { status: "error", formError: "emailNotVerified", unverified: true, values };
      }
      throw error;
    }

    logAuthEvent("login success", "success", { userId });
    await keepGuestCart(userId);
    const wishlistOutcome = await keepWishlistChoice(userId, formData.get("wishlistProduct"));
    await revokeReplacedSession(replaced?.session, userId);
    const target = splitLocalePath(wishlistReturnUrl(returnPath, wishlistOutcome), locale);
    return { status: "success", redirectTo: target.href, redirectLocale: target.locale };
  } catch (error) {
    return unexpectedErrorState("login", error, values);
  }
}

/**
 * Revokes the session this login replaced (an admin logging in again after the 12-hour limit,
 * specs/008-admin-panel FR-003a, research R2), so old sessions don't pile up. It uses Better
 * Auth's adapter rather than `auth.api.revokeSession`: that endpoint authorizes with the old
 * cookie and, when revoking that cookie's own session, deletes the session cookie, which would
 * also wipe the cookie this login just set. Only a session of the same user is revoked, and a
 * failure never fails the login.
 */
async function revokeReplacedSession(replaced: { token: string; userId: string } | undefined, userId: string) {
  if (!replaced || replaced.userId !== userId) return;
  try {
    const context = await auth.$context;
    await context.internalAdapter.deleteSession(replaced.token);
  } catch (error) {
    logAuthEvent("unexpected error", "failure", { userId, reason: `revoke replaced session:${describeError(error)}` });
  }
}

/**
 * Saves the product a guest chose with a heart before being sent here (specs/016-wishlist FR-008,
 * research R5). Best effort: an unknown product or any failure never fails the login. Returns
 * `"full"` when the wishlist had no room, so the page they return to can say so.
 */
async function keepWishlistChoice(userId: string, value: FormDataEntryValue | null): Promise<"full" | null> {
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
async function keepGuestCart(userId: string): Promise<void> {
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
