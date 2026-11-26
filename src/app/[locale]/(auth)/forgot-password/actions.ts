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
 * Requests a password reset link (US4, FR-023, FR-024). The answer is the same neutral
 * confirmation whether or not the address has an account, and the 60-second limit applies to
 * every address, so neither can reveal which emails are registered (FR-035).
 * The locale comes in the hidden `locale` field, never through `.bind()` (specs/020 FR-036).
 */
export async function requestPasswordResetAction(previous: ActionState, formData: FormData): Promise<ActionState> {
  return withNonce(await requestPasswordReset(formData.get("locale"), previous, formData));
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
    // The per-address 60-second wait and the per-device limit (specs/020 FR-016, FR-017); the
    // longer wait wins, and both apply to every address alike (FR-019).
    const ip = getClientIp(await headers());
    const decision = longestWait(
      await checkEmailSend("RESET_EMAIL", email),
      await checkDeviceRequests("RESET_REQUEST", ip),
    );
    if (!decision.allowed) {
      logAuthEvent("throttled", "failure", { emailKey: emailKey(email), deviceKey: deviceKey(ip), reason: "throttle.reset" });
      return {
        status: "error",
        formError: emailWaitError(decision.retryAfterSeconds),
        retryAfterSeconds: decision.retryAfterSeconds,
        values,
      };
    }
    await recordDeviceRequest("RESET_REQUEST", email, ip);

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
