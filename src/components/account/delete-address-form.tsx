"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { deleteAddressAction } from "@/app/[locale]/account/actions";
import { INITIAL_ACCOUNT_ACTION_STATE, type AccountActionState } from "@/lib/account/action-state";
import { AccountFormError, AccountSubmitButton } from "./account-form-parts";

/**
 * Deleting a saved address takes two steps (specs/009-user-profile US2-4, contracts/ui-account.md
 * "DeleteAddressForm"), with and without JavaScript: the first post (`intent=review`) answers
 * `confirm`, which shows the question with "Delete" (`intent=confirm`) and "Keep" (`intent=keep`,
 * which answers `idle` and so brings back the first step). The question takes focus when it
 * appears.
 */
export function DeleteAddressForm({ addressId, name }: { addressId: string; name: string }) {
  const t = useTranslations("account");
  const locale = useLocale();
  const [state, formAction] = useActionState<AccountActionState, FormData>(deleteAddressAction, INITIAL_ACCOUNT_ACTION_STATE);
  const questionRef = useRef<HTMLParagraphElement>(null);
  const confirming = state.status === "confirm";

  useEffect(() => {
    if (confirming) questionRef.current?.focus();
  }, [confirming, state.nonce]);

  if (confirming) {
    return (
      <ConfirmStep
        key={state.nonce}
        formAction={formAction}
        locale={locale}
        addressId={addressId}
        name={name}
        questionRef={questionRef}
      />
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="addressId" value={addressId} />
      <AccountSubmitButton
        label={t("addresses.delete")}
        pendingLabel={t("addresses.deleting")}
        ariaLabel={t("addresses.deleteLabel", { name })}
        name="intent"
        value="review"
        variant="ghost"
        size="default"
      />
      {state.status === "error" ? <AccountFormError focusKey={state.nonce}>{t("errors.unexpected")}</AccountFormError> : null}
    </form>
  );
}

function ConfirmStep({
  formAction,
  locale,
  addressId,
  name,
  questionRef,
}: {
  formAction: (formData: FormData) => void;
  locale: string;
  addressId: string;
  name: string;
  questionRef: React.Ref<HTMLParagraphElement>;
}) {
  const t = useTranslations("account");
  return (
    <form action={formAction} className="flex w-full flex-col gap-3 rounded-sm border border-destructive/30 p-4" data-slot="delete-confirm">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="addressId" value={addressId} />
      <p ref={questionRef} tabIndex={-1} role="alert" className="font-medium text-foreground">
        {t("addresses.deleteQuestion", { name })}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <AccountSubmitButton
          label={t("addresses.deleteConfirm")}
          pendingLabel={t("addresses.deleting")}
          name="intent"
          value="confirm"
          variant="destructive"
          size="default"
        />
        <AccountSubmitButton
          label={t("addresses.deleteKeep")}
          pendingLabel={t("addresses.deleteKeep")}
          name="intent"
          value="keep"
          variant="outline"
          size="default"
        />
      </div>
    </form>
  );
}

