"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { loginAction } from "@/app/[locale]/(auth)/login/actions";
import { Link, useRouter } from "@/i18n/navigation";
import { useSession } from "@/lib/auth/auth-client";
import { PASSWORD_MAX_LENGTH } from "@/lib/auth/schemas";
import { AUTH_LINK_CLASSES } from "./auth-panel";
import { FormAlert } from "./form-alert";
import { FormField } from "./form-field";
import { PasswordField } from "./password-field";
import { ResendVerificationForm } from "./resend-verification-form";
import { SubmitButton } from "./submit-button";
import { useAuthAction } from "./use-auth-action";
import { useErrorText } from "./use-error-text";

type LoginFormProps = {
  /** Already-checked return path (`returnPathSchema`), sent back with the form. */
  next: string;
};

/** Login form (US2). On success it refreshes the header session, then returns the user. */
export function LoginForm({ next }: LoginFormProps) {
  const t = useTranslations("auth");
  const errorText = useErrorText();
  const router = useRouter();
  const { refetch } = useSession();
  const [state, formAction] = useAuthAction(loginAction);

  useEffect(() => {
    if (state.status !== "success" || !state.redirectTo) return;
    const { redirectTo, redirectLocale } = state;
    let cancelled = false;
    void (async () => {
      await refetch();
      if (!cancelled) router.replace(redirectTo, { locale: redirectLocale });
    })();
    return () => {
      cancelled = true;
    };
  }, [state, refetch, router]);

  const error = state.status === "error" ? state : null;
  const fieldError = (field: "email" | "password") => {
    const key = error?.fieldErrors?.[field];
    return key ? errorText(key) : undefined;
  };
  const forgotPasswordLink = (
    <Link href="/forgot-password" className={AUTH_LINK_CLASSES}>
      {t("login.forgotPassword")}
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight text-ink break-words sm:text-3xl">
        {t("login.heading")}
      </h1>

      {error?.formError ? (
        <FormAlert focusKey={state.nonce} message={errorText(error.formError, error.retryAfterSeconds)}>
          {error.formError === "invalidCredentials" || error.formError === "tooManyAttempts"
            ? forgotPasswordLink
            : null}
          {error.formError === "emailNotVerified" && error.values?.email ? (
            <ResendVerificationForm email={error.values.email} submitLabelKey="resendLink" />
          ) : null}
        </FormAlert>
      ) : null}

      <form action={formAction} className="flex flex-col gap-5" noValidate>
        <input type="hidden" name="next" value={next} />
        <FormField
          id="login-email"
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
          id="login-password"
          name="password"
          label={t("fields.password")}
          autoComplete="current-password"
          maxLength={PASSWORD_MAX_LENGTH}
          error={fieldError("password")}
        />
        <SubmitButton label={t("login.submit")} pendingLabel={t("login.pending")} />
      </form>

      <div className="flex flex-col gap-1">
        {forgotPasswordLink}
        <p className="flex flex-wrap items-center gap-x-2 text-muted">
          <span>{t("login.newHere")}</span>
          <Link href="/signup" className={AUTH_LINK_CLASSES}>
            {t("login.createAccount")}
          </Link>
        </p>
      </div>
    </div>
  );
}
