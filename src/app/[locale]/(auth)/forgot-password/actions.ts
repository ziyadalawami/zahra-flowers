"use server";

import { auth } from "@/lib/auth/auth";
import { formText, parseActionLocale, unexpectedErrorState, withNonce } from "@/lib/auth/action-helpers";
import type { ActionState } from "@/lib/auth/action-state";
import { didEmailSendFail, runWithEmailLocale } from "@/lib/auth/email-context";
import { emailOnlySchema, formDataToObject, toFieldErrors } from "@/lib/auth/schemas";
import { logAuthEvent } from "@/lib/auth/log";
import { checkEmailSend, emailKey, recordEmailSent } from "@/lib/auth/throttle-store";

/**
 * Requests a password reset link (US4, FR-023, FR-024). The answer is the same neutral
 * confirmation whether or not the address has an account, and the 60-second limit applies to
 * every address, so neither can reveal which emails are registered (FR-035).
 */
export async function requestPasswordResetAction(
  localeInput: unknown,
  previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withNonce(await requestPasswordReset(localeInput, previous, formData));
}

async function requestPasswordReset(
  localeInput: unknown,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const values = { email: formText(formData, "email") };
  const locale = parseActionLocale(localeInput);
  if (!locale) return { status: "error", formError: "unexpected", values };

  const parsed = emailOnlySchema.safeParse(formDataToObject(formData, ["email"]));
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  }
  const { email } = parsed.data;

  try {
    const decision = await checkEmailSend("RESET_EMAIL", email);
    if (!decision.allowed) {
      logAuthEvent("throttled", "failure", { emailKey: emailKey(email), reason: "RESET_EMAIL" });
      return {
        status: "error",
        formError: "resendTooSoon",
        retryAfterSeconds: decision.retryAfterSeconds,
        values,
      };
    }

    // Better Auth calls `sendResetPassword` only for an existing account, and answers an unknown
    // address the same way after simulating the same work (better-auth 1.7 password routes).
    const sendFailed = await runWithEmailLocale(locale, async () => {
      await auth.api.requestPasswordReset({ body: { email } });
      return didEmailSendFail();
    });
    if (sendFailed) return { status: "error", formError: "emailSendFailed", values };

    // See resend-verification-actions.ts: the wait must not depend on whether an email was sent.
    await recordEmailSent("RESET_EMAIL", email);
    logAuthEvent("reset requested", "success", { emailKey: emailKey(email) });
    return { status: "success", email };
  } catch (error) {
    return unexpectedErrorState("requestPasswordReset", error, values);
  }
}
