"use client";

import { useTranslations } from "next-intl";
import { resendVerificationAction } from "@/app/[locale]/(auth)/resend-verification-actions";
import { CooldownSubmit } from "./cooldown-submit";
import { FormAlert } from "./form-alert";
import { FormField } from "./form-field";
import { useAuthAction } from "./use-auth-action";
import { useErrorText } from "./use-error-text";

type ResendVerificationFormProps = {
  /** Prefilled address; with `showEmailField={false}` it is sent as a hidden field. */
  email?: string;
  showEmailField?: boolean;
  submitLabelKey: "submit" | "submitNewLink" | "resendLink";
  variant?: "primary" | "secondary";
};

/**
 * Requests a new verification link (FR-010). Shows the neutral confirmation on success, and a
 * countdown that re-enables the button at 0 while the 60-second limit applies.
 */
export function ResendVerificationForm({
  email = "",
  showEmailField = false,
  submitLabelKey,
  variant = "secondary",
}: ResendVerificationFormProps) {
  const t = useTranslations("auth");
  const errorText = useErrorText();
  const [state, formAction, , locale] = useAuthAction(resendVerificationAction);

  const submitLabel = t(`resendVerification.${submitLabelKey}`);
  const pendingLabel = t("resendVerification.pending");
  const enteredEmail = state.status === "error" ? (state.values?.email ?? email) : email;
  const formError = state.status === "error" ? state.formError : undefined;
  const fieldError =
    state.status === "error" && state.fieldErrors?.email ? errorText(state.fieldErrors.email) : undefined;

  return (
    <div className="flex flex-col gap-3">
      {state.status === "success" ? (
        <p role="status" className="rounded-md border border-success/30 bg-accent p-3 text-accent-foreground">
          {t("resendVerification.sentBody")}
        </p>
      ) : null}

      <form action={formAction} className="flex flex-col gap-3" noValidate>

        <input type="hidden" name="locale" value={locale} />
        {showEmailField ? (
          <FormField
            id="resend-email"
            name="email"
            type="email"
            label={t("fields.email")}
            autoComplete="email"
            dir="ltr"
            required
            defaultValue={enteredEmail}
            error={fieldError}
          />
        ) : (
          <input type="hidden" name="email" value={email} />
        )}

        {formError && formError !== "resendTooSoon" ? (
          <FormAlert focusKey={state.nonce} message={errorText(formError, state.status === "error" ? state.retryAfterSeconds : 0)} />
        ) : null}

        <CooldownSubmit
          state={state}
          label={submitLabel}
          pendingLabel={pendingLabel}
          variant={variant}
        />
      </form>
    </div>
  );
}
