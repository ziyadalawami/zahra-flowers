"use client";

import { useTranslations } from "next-intl";
import { requestPasswordResetAction } from "@/app/[locale]/(auth)/forgot-password/actions";
import { Link } from "@/i18n/navigation";
import { AUTH_LINK_CLASSES, AuthPanel } from "./auth-panel";
import { CooldownSubmit } from "./cooldown-submit";
import { FormAlert } from "./form-alert";
import { FormField } from "./form-field";
import { useAuthAction } from "./use-auth-action";
import { useErrorText } from "./use-error-text";

/**
 * "Forgot your password?" form (US4). Success shows the same neutral panel for every address
 * (FR-023, FR-035); a request within 60 seconds shows a live countdown.
 */
export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const errorText = useErrorText();
  const [state, formAction, , locale] = useAuthAction(requestPasswordResetAction);

  const backToLogin = (
    <Link href="/login" className={AUTH_LINK_CLASSES}>
      {t("forgotPassword.backToLogin")}
    </Link>
  );

  if (state.status === "success") {
    return (
      <AuthPanel
        role="status"
        heading={t("forgotPassword.sentHeading")}
        body={t("forgotPassword.sentBody", { email: state.email ?? "" })}
      >
        {backToLogin}
      </AuthPanel>
    );
  }

  const error = state.status === "error" ? state : null;
  const emailError = error?.fieldErrors?.email ? errorText(error.fieldErrors.email) : undefined;

  return (
    <AuthPanel heading={t("forgotPassword.heading")} body={t("forgotPassword.intro")}>
      {error?.formError && error.formError !== "resendTooSoon" ? (
        <FormAlert focusKey={state.nonce} message={errorText(error.formError, error.retryAfterSeconds)} />
      ) : null}

      <form action={formAction} className="flex flex-col gap-5" noValidate>

        <input type="hidden" name="locale" value={locale} />
        <FormField
          id="forgot-password-email"
          name="email"
          type="email"
          label={t("fields.email")}
          autoComplete="email"
          dir="ltr"
          required
          defaultValue={error?.values?.email ?? ""}
          error={emailError}
        />
        <CooldownSubmit
          state={state}
          label={t("forgotPassword.submit")}
          pendingLabel={t("forgotPassword.pending")}
        />
      </form>

      {backToLogin}
    </AuthPanel>
  );
}
