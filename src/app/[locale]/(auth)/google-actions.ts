"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { parseActionLocale, unexpectedErrorState, withNonce } from "@/lib/auth/action-helpers";
import type { ActionState } from "@/lib/auth/action-state";
import {
  GOOGLE_LOGIN_COOKIE,
  GOOGLE_LOGIN_COOKIE_MAX_AGE_SECONDS,
  googleLoginFromSchema,
  type GoogleLoginCookie,
} from "@/lib/auth/google-rules";
import { logAuthEvent } from "@/lib/auth/log";
import { returnPathSchema } from "@/lib/auth/schemas";
import { checkDeviceRequests, deviceKey, getClientIp, recordDeviceRequest } from "@/lib/auth/throttle-store";
import { GOOGLE_LOGIN_ENABLED, SECURE_COOKIES } from "@/lib/env";
import { pendingWishlistProductSchema } from "@/lib/wishlist/schemas";

/**
 * Starts a Google login from the login or sign-up page (specs/021-google-login research R2,
 * contracts/routes.md). A plain form post, so it works without JavaScript (FR-005): it checks the
 * device limit (FR-018), remembers where to return and the pending heart in a short-lived cookie
 * (research R4), and sends the browser to Google. The fields come in as hidden inputs, never
 * through `.bind()` (specs/020 FR-036).
 */
export async function googleLoginAction(previous: ActionState, formData: FormData): Promise<ActionState> {
  const result = await startGoogleLogin(previous, formData);
  if (typeof result === "string") redirect(result);
  return withNonce(result);
}

/** The Google URL to send the browser to, or the state to show on the form. */
async function startGoogleLogin(_previous: ActionState, formData: FormData): Promise<ActionState | string> {
  const locale = parseActionLocale(formData.get("locale"));
  const from = googleLoginFromSchema.safeParse(formData.get("from"));
  if (!locale || !from.success || !GOOGLE_LOGIN_ENABLED) return { status: "error", formError: "unexpected" };

  const next = returnPathSchema(locale).parse(formData.get("next"));
  const wishlist = pendingWishlistProductSchema.parse(formData.get("wishlistProduct")) ?? null;

  try {
    const requestHeaders = await headers();
    const ip = getClientIp(requestHeaders);
    const decision = await checkDeviceRequests("GOOGLE_LOGIN_REQUEST", ip);
    if (!decision.allowed) {
      logAuthEvent("throttled", "failure", { deviceKey: deviceKey(ip), reason: "throttle.google" });
      return { status: "error", formError: "tooManyAttempts", retryAfterSeconds: decision.retryAfterSeconds };
    }
    await recordDeviceRequest("GOOGLE_LOGIN_REQUEST", undefined, ip);

    const pending: GoogleLoginCookie = { from: from.data, next, wishlist };
    (await cookies()).set(GOOGLE_LOGIN_COOKIE, JSON.stringify(pending), {
      httpOnly: true,
      sameSite: "lax",
      secure: SECURE_COOKIES,
      path: "/",
      maxAge: GOOGLE_LOGIN_COOKIE_MAX_AGE_SECONDS,
    });

    // The session this login may replace (an admin logging in again), ended by the session hook
    // once the new one exists (research R7). Only its id travels in the OAuth state.
    const replaced = await auth.api.getSession({ headers: requestHeaders });

    const finishPath = `/${locale}/login/google`;
    const { url } = await auth.api.signInSocial({
      body: {
        provider: "google",
        callbackURL: finishPath,
        errorCallbackURL: finishPath,
        disableRedirect: true,
        additionalData: { locale, ...(replaced ? { replacedSessionId: replaced.session.id } : {}) },
        // Asks Google to show its own screens in the store's language (FR-021, best effort).
        additionalParams: { hl: locale },
      },
      headers: requestHeaders,
    });
    if (!url) return { status: "error", formError: "unexpected" };

    logAuthEvent("google login start", "success", { deviceKey: deviceKey(ip) });
    return url;
  } catch (error) {
    return unexpectedErrorState("googleLogin", error);
  }
}
