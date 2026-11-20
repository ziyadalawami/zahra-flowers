"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect } from "react";
import { updateProfileAction } from "@/app/[locale]/account/actions";
import { TextField } from "@/components/checkout/address-fields";
import { useSession } from "@/lib/auth/auth-client";
import { INITIAL_ACCOUNT_ACTION_STATE, type AccountActionState } from "@/lib/account/action-state";
import { AccountFormError, AccountStatus, AccountSubmitButton } from "./account-form-parts";

type ProfileFormProps = {
  defaults: { name: string; phone: string };
  email: string;
};

const FIELD_ORDER = ["name", "phone"] as const;

function fieldId(field: (typeof FIELD_ORDER)[number]): string {
  return `profile-${field}`;
}

/**
 * Personal details (specs/009-user-profile US1, FR-004–FR-007, contracts/ui-account.md
 * "ProfileForm"). The action is passed straight to `useActionState` with the locale in a hidden
 * field, so the form works without JavaScript. After a save the session is refetched, so the
 * header's account menu shows the new name at once (research R2).
 */
export function ProfileForm({ defaults, email }: ProfileFormProps) {
  const t = useTranslations("account");
  const tAuth = useTranslations("auth.errors");
  const tCheckout = useTranslations("checkout.errors");
  const locale = useLocale();
  const { refetch } = useSession();
  const [state, formAction] = useActionState<AccountActionState, FormData>(updateProfileAction, INITIAL_ACCOUNT_ACTION_STATE);

  const values = state.status === "error" || state.status === "success" ? { ...defaults, ...state.values } : defaults;
  const fieldErrors = state.status === "error" ? (state.fieldErrors ?? {}) : {};

  useEffect(() => {
    if (state.status === "success") void refetch();
    if (state.status === "error") {
      const first = FIELD_ORDER.find((field) => fieldErrors[field]);
      if (first) document.getElementById(fieldId(first))?.focus();
    }
    // Run once per answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.nonce]);

  function errorText(field: (typeof FIELD_ORDER)[number]): string | null {
    const key = fieldErrors[field];
    if (!key) return null;
    if (key === "nameRequired" || key === "nameTooLong") return tAuth(key);
    return tCheckout("invalidPhone");
  }

  function field(name: (typeof FIELD_ORDER)[number]) {
    return {
      id: fieldId(name),
      errorId: `${fieldId(name)}-error`,
      error: errorText(name),
      defaultValue: values[name] ?? "",
    };
  }

  return (
    <form key={state.nonce ?? "initial"} action={formAction} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />

      {state.status === "success" ? <AccountStatus focusKey={state.nonce}>{t("details.saved")}</AccountStatus> : null}
      {state.status === "error" && state.formError ? (
        <AccountFormError focusKey={state.nonce}>{t("errors.unexpected")}</AccountFormError>
      ) : null}

      <TextField label={t("details.name")} name="name" field={field("name")} autoComplete="name" dir="auto" />

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-foreground">{t("details.email")}</span>
        <span dir="ltr" className="text-start break-all text-foreground">
          {email}
        </span>
        <span className="text-sm text-muted-foreground">{t("details.emailHint")}</span>
      </div>

      <TextField
        label={t("details.phone")}
        name="phone"
        field={field("phone")}
        hint={t("details.phoneHint")}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        dir="ltr"
      />

      <AccountSubmitButton label={t("details.submit")} pendingLabel={t("details.submitting")} />
    </form>
  );
}
