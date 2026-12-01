"use client";

import { useTranslations } from "next-intl";
import { signUpAction } from "@/app/[locale]/(auth)/signup/actions";
import { Link } from "@/i18n/navigation";
import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/field-limits";
import { AUTH_HEADING_CLASSES, AUTH_LINK_CLASSES, AuthPanel } from "./auth-panel";
import { FormAlert } from "./form-alert";
import { FormField } from "./form-field";
import { GoogleLoginSection, type GoogleLoginOptions } from "./google-login-section";
import { PasswordField } from "./password-field";
import { ResendVerificationForm } from "./resend-verification-form";
import { SubmitButton } from "./submit-button";
import { useAuthAction } from "./use-auth-action";
import { useErrorText } from "./use-error-text";

type SignUpFormProps = {
  /** Present when Google login is on (specs/021-google-login FR-006). */
  google?: GoogleLoginOptions & { next: string; wishlistProduct?: string };
};

/** Sign-up form; after success it is replaced by the "check your email" panel (US1). */
export function SignUpForm({ google }: SignUpFormProps) {
  const t = useTranslations("auth");
  const errorText = useErrorText();
  const [state, formAction, , locale] = useAuthAction(signUpAction);

  const sentTo =
    state.status === "success"
      ? state.email
      : state.status === "error" && state.formError === "emailSendFailed"
        ? state.values?.email
        : undefined;

  if (sentTo) {
    const sendFailed = state.status === "error";
    return (
      <AuthPanel role="status" heading={t("checkEmail.heading")} body={t("checkEmail.sentTo", { email: sentTo })}>
        {sendFailed ? <FormAlert focusKey={state.nonce} message={errorText("emailSendFailed")} /> : null}
        <ResendVerificationForm email={sentTo} submitLabelKey="submit" />
        <Link href="/login" className={AUTH_LINK_CLASSES}>
          {t("checkEmail.backToLogin")}
        </Link>
      </AuthPanel>
    );
  }

  const error = state.status === "error" ? state : null;
  const fieldError = (field: "name" | "email" | "password") => {
    const key = error?.fieldErrors?.[field];
    return key ? errorText(key) : undefined;
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className={AUTH_HEADING_CLASSES}>
        {t("signUp.heading")}
      </h1>

      {google ? (
        <GoogleLoginSection from="signup" next={google.next} wishlistProduct={google.wishlistProduct} error={google.error} />
      ) : null}

      {error?.formError ? (
        <FormAlert focusKey={state.nonce} message={errorText(error.formError, error.retryAfterSeconds)}>
          {error.formError === "emailTaken" ? (
            <>
              <Link href="/login" className={AUTH_LINK_CLASSES}>
                {t("signUp.logIn")}
              </Link>
              <Link href="/forgot-password" className={AUTH_LINK_CLASSES}>
                {t("signUp.resetPassword")}
              </Link>
              {error.unverified && error.values?.email ? (
                <ResendVerificationForm email={error.values.email} submitLabelKey="resendLink" />
              ) : null}
            </>
          ) : null}
        </FormAlert>
      ) : null}

      <form action={formAction} className="flex flex-col gap-5" noValidate>

        <input type="hidden" name="locale" value={locale} />
        <FormField
          id="signup-name"
          name="name"
          label={t("fields.name")}
          autoComplete="name"
          required
          maxLength={NAME_MAX_LENGTH}
          defaultValue={error?.values?.name ?? ""}
          error={fieldError("name")}
        />
        <FormField
          id="signup-email"
          name="email"
          type="email"
          label={t("fields.email")}
          autoComplete="email"
          dir="ltr"
          required
          defaultValue={error?.values?.email ?? ""}
          error={fieldError("email")}
        />
        <PasswordField
          id="signup-password"
          name="password"
          label={t("fields.password")}
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          hint={t("fields.passwordRules")}
          error={fieldError("password")}
        />
        <SubmitButton label={t("signUp.submit")} pendingLabel={t("signUp.pending")} />
      </form>

      <p className="flex flex-wrap items-center gap-x-2 border-t border-border pt-4 text-muted-foreground">
        <span>{t("signUp.haveAccount")}</span>
        <Link href="/login" className={AUTH_LINK_CLASSES}>
          {t("signUp.logIn")}
        </Link>
      </p>
    </div>
  );
}
