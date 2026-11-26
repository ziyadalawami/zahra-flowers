import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { prisma } from "@/lib/db";
import { env, GOOGLE_LOGIN_MODE, SECURE_COOKIES } from "@/lib/env";
import { buildEmailLink } from "@/lib/email/render";
import { sendEmail } from "@/lib/email/send-email";
import { buildPasswordChangedEmail } from "@/lib/email/templates/password-changed";
import { buildPasswordResetEmail } from "@/lib/email/templates/password-reset";
import { buildVerificationEmail } from "@/lib/email/templates/verification";
import { getEmailLocale, markEmailSendFailed } from "./email-context";
import { fakeGoogleOAuthConfig } from "./fake-google";
import {
  googleAccountCreateAfter,
  googleAccountCreateBefore,
  googleProfileFields,
  googleSessionCreateAfter,
  googleUserCreateBefore,
} from "./google-hooks";
import { describeError, logAuthEvent } from "./log";
import { RESET_IDENTIFIER_PREFIX } from "./reset-token";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./schemas";
import { emailKey, recordEmailSent } from "./throttle-store";

const DAY_SECONDS = 24 * 60 * 60;

/** Our additional user field, read safely from the callback's user object. */
function userLocale(user: object): string | undefined {
  const value: unknown = "locale" in user ? user.locale : undefined;
  return typeof value === "string" ? value : undefined;
}

/**
 * Google login (specs/021-google-login research R1, R12, R13): the built-in provider with
 * `GOOGLE_LOGIN=google`, the stand-in registered under the same id with `GOOGLE_LOGIN=fake`, and
 * nothing when it is off. Both use `/api/auth/callback/google` and the same profile mapping.
 */
const mapGoogleProfile = (profile: { name?: unknown; email?: unknown }) => googleProfileFields(profile.name, profile.email);

const googleProvider =
  GOOGLE_LOGIN_MODE === "google"
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID ?? "",
          clientSecret: env.GOOGLE_CLIENT_SECRET ?? "",
          prompt: "select_account" as const,
          mapProfileToUser: mapGoogleProfile,
        },
      }
    : {};

const fakeGooglePlugins =
  GOOGLE_LOGIN_MODE === "fake"
    ? [genericOAuth({ config: [fakeGoogleOAuthConfig(env.BETTER_AUTH_URL, env.BETTER_AUTH_SECRET, mapGoogleProfile)] })]
    : [];

/**
 * Better Auth server configuration (research R1, R8). Verified against better-auth 1.7.23:
 * - `session.disableSessionRefresh` exists, so using the site never extends a session (FR-017).
 * - Verification tokens are HS256 JWTs signed with the secret, carrying `email`, `userId`,
 *   `iat` and `exp`; they are not stored (`src/lib/auth/verify.ts` relies on this, R7).
 * - Reset tokens are `verifications` rows with identifier `reset-password:{token}` (R7).
 * - Sign-in checks the password before the verification status (R9).
 * - A duplicate sign-up returns a fake success, so the sign-up action looks the email up first.
 */
export const auth = betterAuth({
  appName: "Zahra Flowers",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.BETTER_AUTH_URL],
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  user: {
    additionalFields: {
      // Validated as "en" | "ar" by the sign-up Zod schema before it reaches Better Auth.
      locale: { type: "string", required: true, input: true },
      emailVerificationSentAt: { type: "date", required: false, input: false },
      // May use the admin panel (specs/008-admin-panel research R1). `input: false`: no sign-up or
      // update request can set it; only scripts/admin-role.ts does (FR-005).
      isAdmin: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },
  session: {
    expiresIn: 30 * DAY_SECONDS,
    disableSessionRefresh: true,
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,

    async sendResetPassword({ user, token }) {
      // Only the newest reset link works (FR-024): drop this user's other reset tokens.
      await prisma.verification.deleteMany({
        where: {
          value: user.id,
          identifier: { startsWith: RESET_IDENTIFIER_PREFIX, not: `${RESET_IDENTIFIER_PREFIX}${token}` },
        },
      });

      const locale = getEmailLocale(userLocale(user));
      const url = buildEmailLink(env.BETTER_AUTH_URL, locale, `/reset-password/${token}`);
      try {
        await sendEmail({
          ...buildPasswordResetEmail({ locale, name: user.name, url }),
          to: user.email,
          type: "passwordReset",
          locale,
        });
      } catch (error) {
        markEmailSendFailed();
        logAuthEvent("email failure", "failure", { userId: user.id, reason: describeError(error) });
        return;
      }
      await recordEmailSent("RESET_EMAIL", user.email);
    },

    async onPasswordReset({ user }) {
      // Completing a reset proves the user owns the address (US4-6, FR-026).
      if (!user.emailVerified) {
        await prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } });
      }
      logAuthEvent("reset completed", "success", { userId: user.id });

      const locale = getEmailLocale(userLocale(user));
      const forgotPasswordUrl = buildEmailLink(env.BETTER_AUTH_URL, locale, "/forgot-password");
      try {
        await sendEmail({
          ...buildPasswordChangedEmail({
            locale,
            name: user.name,
            forgotPasswordUrl,
            changedAt: new Date(),
            timeZone: env.STORE_TIME_ZONE,
          }),
          to: user.email,
          type: "passwordChanged",
          locale,
        });
      } catch (error) {
        // The password has already changed; a failed notice must not undo it.
        logAuthEvent("email failure", "failure", { userId: user.id, reason: describeError(error) });
      }
    },
  },
  emailVerification: {
    expiresIn: DAY_SECONDS,
    sendOnSignUp: false,
    sendOnSignIn: false,
    autoSignInAfterVerification: false,

    async sendVerificationEmail({ user, token }) {
      // Captured before sending, so a slow provider can't make this link look older than
      // `emailVerificationSentAt` (data-model.md "Newest only").
      const sentAt = new Date();
      const locale = getEmailLocale(userLocale(user));
      const url = buildEmailLink(env.BETTER_AUTH_URL, locale, `/verify-email/${token}`);
      try {
        await sendEmail({
          ...buildVerificationEmail({ locale, name: user.name, url }),
          to: user.email,
          type: "verification",
          locale,
        });
      } catch (error) {
        markEmailSendFailed();
        logAuthEvent("email failure", "failure", { userId: user.id, reason: describeError(error) });
        return;
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerificationSentAt: sentAt },
      });
      await recordEmailSent("VERIFICATION_EMAIL", user.email);
      logAuthEvent("verification sent", "success", { userId: user.id, emailKey: emailKey(user.email) });
    },
  },
  // Stated, not inferred: the session cookie is Secure exactly when the site is https, the same
  // rule as the guest cart cookie (specs/020-roles-security-hardening FR-029, research R8). There
  // is deliberately no `session.cookieCache`, so a role change applies on the next request (FR-003).
  advanced: { useSecureCookies: SECURE_COOKIES },
  socialProviders: googleProvider,
  /**
   * Google account linking (specs/021-google-login research R6, R10), verified in
   * `oauth2/link-account.mjs`: a known Google account (by its `sub`) logs in to its user; otherwise
   * a user with the same email gets Google linked only when Google says the email is verified
   * ("google" is deliberately not a trusted provider). `requireLocalEmailVerified: false` lets an
   * unverified account be linked; the hooks then remove its password (FR-011). Nothing from
   * Google ever overwrites the name or language, and its tokens are never stored or refreshed.
   */
  account: {
    updateAccountOnSignIn: false,
    accountLinking: {
      enabled: true,
      requireLocalEmailVerified: false,
      allowDifferentEmails: false,
      updateUserInfoOnLink: false,
    },
  },
  databaseHooks: {
    user: { create: { before: googleUserCreateBefore } },
    account: { create: { before: googleAccountCreateBefore, after: googleAccountCreateAfter } },
    session: { create: { after: googleSessionCreateAfter } },
  },
  // nextCookies() stays last so it sees every cookie the other plugins set.
  plugins: [...fakeGooglePlugins, nextCookies()],
});

export type Auth = typeof auth;
