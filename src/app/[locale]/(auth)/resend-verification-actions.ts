"use server";

import { auth } from "@/lib/auth/auth";
import { formText, parseActionLocale, unexpectedErrorState, withNonce } from "@/lib/auth/action-helpers";
import type { ActionState } from "@/lib/auth/action-state";
import { didEmailSendFail, runWithEmailLocale } from "@/lib/auth/email-context";
import { emailOnlySchema, formDataToObject, toFieldErrors } from "@/lib/auth/schemas";
import { logAuthEvent } from "@/lib/auth/log";
import { checkEmailSend, emailKey, recordEmailSent } from "@/lib/auth/throttle-store";

/**
 * Sends a new verification link (FR-010, US5). Used from the check-your-email panel, the
 * verify-email page, the login page and the sign-up "already exists" message.
 *
 * The answer is the same whether the address has no account, an unverified one or a verified
 * one, and the 60-second limit applies to every address (FR-035, contracts/routes.md).
 */
export async function resendVerificationAction(
  localeInput: unknown,
  previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return withNonce(await resendVerification(localeInput, previous, formData));
}

async function resendVerification(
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
    const decision = await checkEmailSend("VERIFICATION_EMAIL", email);
    if (!decision.allowed) {
      logAuthEvent("throttled", "failure", { emailKey: emailKey(email), reason: "VERIFICATION_EMAIL" });
      return {
        status: "error",
        formError: "resendTooSoon",
        retryAfterSeconds: decision.retryAfterSeconds,
        values,
      };
    }

    // Better Auth sends only for an existing, unverified account and answers every other case
    // the same way, after a constant minimum delay (better-auth 1.7 send-verification-email).
    const sendFailed = await runWithEmailLocale(locale, async () => {
      await auth.api.sendVerificationEmail({ body: { email } });
      return didEmailSendFail();
    });
    if (sendFailed) return { status: "error", formError: "emailSendFailed", values };

    // The callback records a real send; recording here too gives addresses that got no email
    // the same 60-second wait, so the wait can't reveal which addresses have accounts.
    await recordEmailSent("VERIFICATION_EMAIL", email);
    return { status: "success" };
  } catch (error) {
    return unexpectedErrorState("resendVerification", error, values);
  }
}
