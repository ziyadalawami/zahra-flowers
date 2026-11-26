import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { auth } from "./auth";
import { didEmailSendFail, runWithEmailLocale } from "./email-context";
import { logAuthEvent } from "./log";
import { emailWaitError, longestWait } from "./throttle";
import {
  checkDeviceRequests,
  checkEmailSend,
  deviceKey,
  emailKey,
  recordDeviceRequest,
  recordEmailSent,
} from "./throttle-store";

export type PasswordResetRequestResult =
  | { ok: true }
  | { ok: false; error: "resendTooSoon" | "tooManyAttempts"; retryAfterSeconds: number }
  | { ok: false; error: "emailSendFailed" };

/**
 * Sends a password reset link, with the limits every reset request takes (specs/002 US4,
 * specs/020 FR-016, FR-017): the per-address 60-second wait and the per-device limit; the longer
 * wait wins. Used by "Forgot your password?" and by "Set a password" on My account
 * (specs/021-google-login FR-022). Better Auth sends only to an existing account and answers an
 * unknown address the same way, so the result never reveals whether an email is registered.
 */
export async function requestPasswordResetLink(
  email: string,
  locale: AppLocale,
  ip: string,
): Promise<PasswordResetRequestResult> {
  const decision = longestWait(
    await checkEmailSend("RESET_EMAIL", email),
    await checkDeviceRequests("RESET_REQUEST", ip),
  );
  if (!decision.allowed) {
    logAuthEvent("throttled", "failure", { emailKey: emailKey(email), deviceKey: deviceKey(ip), reason: "throttle.reset" });
    return { ok: false, error: emailWaitError(decision.retryAfterSeconds), retryAfterSeconds: decision.retryAfterSeconds };
  }
  await recordDeviceRequest("RESET_REQUEST", email, ip);

  const sendFailed = await runWithEmailLocale(locale, async () => {
    await auth.api.requestPasswordReset({ body: { email } });
    return didEmailSendFail();
  });
  if (sendFailed) return { ok: false, error: "emailSendFailed" };

  // The wait must not depend on whether an email was sent (see resend-verification-actions.ts).
  await recordEmailSent("RESET_EMAIL", email);
  logAuthEvent("reset requested", "success", { emailKey: emailKey(email) });
  return { ok: true };
}
