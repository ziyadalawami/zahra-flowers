"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { setDefaultAddressAction } from "@/app/[locale]/account/actions";
import { INITIAL_ACCOUNT_ACTION_STATE, type AccountActionState } from "@/lib/account/action-state";
import { AccountFormError, AccountSubmitButton } from "./account-form-parts";

/**
 * "Set as default" for one saved address (specs/009-user-profile US2-5, FR-012). Success and a
 * vanished address both redirect to the refreshed list; only an unexpected failure stays here.
 * The accessible name includes the address's name, so a list of these buttons can be told apart.
 */
export function SetDefaultForm({ addressId, name }: { addressId: string; name: string }) {
  const t = useTranslations("account");
  const locale = useLocale();
  const [state, formAction] = useActionState<AccountActionState, FormData>(setDefaultAddressAction, INITIAL_ACCOUNT_ACTION_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="addressId" value={addressId} />
      <AccountSubmitButton
        label={t("addresses.setDefault")}
        pendingLabel={t("addresses.setting")}
        ariaLabel={t("addresses.setDefaultLabel", { name })}
        variant="outline"
        size="default"
      />
      {state.status === "error" ? <AccountFormError focusKey={state.nonce}>{t("errors.unexpected")}</AccountFormError> : null}
    </form>
  );
}
