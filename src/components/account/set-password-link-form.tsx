"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { requestPasswordLinkAction } from "@/app/[locale]/account/actions";
import { useErrorText } from "@/components/auth/use-error-text";
import { INITIAL_ACCOUNT_ACTION_STATE, type AccountActionState } from "@/lib/account/action-state";
import { AccountFormError, AccountStatus, AccountSubmitButton } from "./account-form-parts";

/** How long a reset link works, in hours (`resetPasswordTokenExpiresIn` in `auth.ts`). */
const LINK_HOURS = 1;

/**
 * "Set a password" for an account that logs in only with Google (specs/021-google-login US4,
 * FR-022, contracts/ui.md). It sends the usual password reset email to the account's own address;
 * the link sets the first password. Works without JavaScript.
 */
export function SetPasswordLinkForm({ email }: { email: string }) {
  const t = useTranslations("account");
  const authErrorText = useErrorText();
  const locale = useLocale();
  const [state, formAction] = useActionState<AccountActionState, FormData>(
    requestPasswordLinkAction,
    INITIAL_ACCOUNT_ACTION_STATE,
  );

  function errorText(): string {
    if (state.status !== "error") return "";
    switch (state.formError) {
      case "resendTooSoon":
      case "tooManyAttempts":
      case "emailSendFailed":
        return authErrorText(state.formError, state.retryAfterSeconds);
      default:
        return t("errors.unexpected");
    }
  }

  return (
    <form action={formAction} className="flex flex-col gap-6" data-slot="set-password-link">
      <input type="hidden" name="locale" value={locale} />
      <p className="leading-relaxed text-muted-foreground">{t("password.googleOnly")}</p>
      {state.status === "success" ? (
        <AccountStatus focusKey={state.nonce}>{t("password.linkSent", { email, hours: LINK_HOURS })}</AccountStatus>
      ) : null}
      {state.status === "error" ? <AccountFormError focusKey={state.nonce}>{errorText()}</AccountFormError> : null}
      <div>
        <AccountSubmitButton label={t("password.setPassword")} pendingLabel={t("password.setPasswordPending")} />
      </div>
    </form>
  );
}
