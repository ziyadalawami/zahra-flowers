"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth/auth";
import { formText, parseActionLocale, unexpectedErrorState, withNonce } from "@/lib/auth/action-helpers";
import type { ActionState } from "@/lib/auth/action-state";
import { mapLoginError } from "@/lib/auth/error-mapping";
import { logAuthEvent } from "@/lib/auth/log";
import { splitLocalePath } from "@/lib/auth/safe-return-path";
import { formDataToObject, loginSchema, returnPathSchema, toFieldErrors } from "@/lib/auth/schemas";
import { checkLogin, emailKey, getClientIp, recordLoginFailure } from "@/lib/auth/throttle-store";

/**
 * Logs a verified user in (US2, FR-011–FR-016). Throttling runs before the password check
 * (research R6); only "wrong email or password" counts as a failure.
 */
export async function loginAction(
  localeInput: unknown,
  previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withNonce(await logIn(localeInput, previous, formData));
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
    const target = splitLocalePath(returnPath, locale);
    return { status: "success", redirectTo: target.href, redirectLocale: target.locale };
  } catch (error) {
    return unexpectedErrorState("login", error, values);
  }
}
