"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth/auth";
import { formText, parseActionLocale, unexpectedErrorState, withNonce } from "@/lib/auth/action-helpers";
import type { ActionState } from "@/lib/auth/action-state";
import { didEmailSendFail, runWithEmailLocale } from "@/lib/auth/email-context";
import { emailOnlySchema, formDataToObject, toFieldErrors } from "@/lib/auth/schemas";
import { logAuthEvent } from "@/lib/auth/log";
import { emailWaitError, longestWait } from "@/lib/auth/throttle";
import {
  checkDeviceRequests,
  checkEmailSend,
  deviceKey,
  emailKey,
  getClientIp,
  recordDeviceRequest,
  recordEmailSent,
} from "@/lib/auth/throttle-store";

/**
 * Sends a new verification link (FR-010, US5). Used from the check-your-email panel, the
 * verify-email page, the login page and the sign-up "already exists" message.
 *
 * The answer is the same whether the address has no account, an unverified one or a verified
 * one, and the 60-second limit applies to every address (FR-035, contracts/routes.md).
 * The locale comes in the hidden `locale` field, never through `.bind()` (specs/020 FR-036).
 */
export async function resendVerificationAction(previous: ActionState, formData: FormData): Promise<ActionState> {
  return withNonce(await resendVerification(formData.get("locale"), previous, formData));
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
    // The per-address 60-second wait and the per-device limit (specs/020 FR-016, FR-017); the
    // longer wait wins, and both apply to every address alike (FR-019).
    const ip = getClientIp(await headers());
    const decision = longestWait(
      await checkEmailSend("VERIFICATION_EMAIL", email),
      await checkDeviceRequests("VERIFICATION_REQUEST", ip),
    );
    if (!decision.allowed) {
      logAuthEvent("throttled", "failure", { emailKey: emailKey(email), deviceKey: deviceKey(ip), reason: "throttle.resend" });
      return {
        status: "error",
        formError: emailWaitError(decision.retryAfterSeconds),
        retryAfterSeconds: decision.retryAfterSeconds,
        values,
      };
    }
    await recordDeviceRequest("VERIFICATION_REQUEST", email, ip);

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
