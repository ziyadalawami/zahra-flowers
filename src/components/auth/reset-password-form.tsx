"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { resetPasswordAction } from "@/app/[locale]/(auth)/reset-password/[token]/actions";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/lib/auth/auth-client";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/field-limits";
import { AUTH_LINK_CLASSES, AuthPanel } from "./auth-panel";
import { FormAlert } from "./form-alert";
import { PasswordField } from "./password-field";
import { ResetLinkInvalidPanel } from "./reset-link-invalid-panel";
import { SubmitButton } from "./submit-button";
import { useAuthAction } from "./use-auth-action";
import { useErrorText } from "./use-error-text";

type ResetPasswordFormProps = {
  /** Already-checked reset token; the action checks it again. */
  token: string;
};

/** "Choose a new password" form (US4). Both fields clear after any rejected attempt (FR-028). */
export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const t = useTranslations("auth");
  const errorText = useErrorText();
  const { refetch } = useSession();
  const [state, formAction, , locale] = useAuthAction(resetPasswordAction);

  // A reset logs the account out everywhere (FR-026), so the header must stop showing it.
  useEffect(() => {
    if (state.status === "success") void refetch();
  }, [state, refetch]);

  if (state.status === "success") {
    return (
      <AuthPanel role="status" heading={t("resetPassword.changedHeading")} body={t("resetPassword.changedBody")}>
        <Link href="/login" className={AUTH_LINK_CLASSES}>
          {t("resetPassword.logIn")}
        </Link>
      </AuthPanel>
    );
  }

  const error = state.status === "error" ? state : null;
  if (error?.formError === "linkInvalid") return <ResetLinkInvalidPanel />;

  const fieldError = (field: "password" | "confirmPassword") => {
    const key = error?.fieldErrors?.[field];
    return key ? errorText(key) : undefined;
  };

  return (
    <AuthPanel heading={t("resetPassword.heading")}>
      {error?.formError ? <FormAlert focusKey={state.nonce} message={errorText(error.formError)} /> : null}

      <form action={formAction} className="flex flex-col gap-5" noValidate>

        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="token" value={token} />
        <PasswordField
          id="reset-password"
          name="password"
          label={t("fields.newPassword")}
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          hint={t("fields.passwordRules")}
          error={fieldError("password")}
        />
        <PasswordField
          id="reset-confirm-password"
          name="confirmPassword"
          label={t("fields.confirmPassword")}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          error={fieldError("confirmPassword")}
        />
        <SubmitButton label={t("resetPassword.submit")} pendingLabel={t("resetPassword.pending")} />
      </form>
    </AuthPanel>
  );
}
