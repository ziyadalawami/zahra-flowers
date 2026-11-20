"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect } from "react";
import { createAddressAction, updateAddressAction } from "@/app/[locale]/account/actions";
import { TextAreaField, TextField } from "@/components/checkout/address-fields";
import { Link } from "@/i18n/navigation";
import { INITIAL_ACCOUNT_ACTION_STATE, type AccountActionState } from "@/lib/account/action-state";
import { SAVED_ADDRESS_LIMIT } from "@/lib/account/address-rules";
import { ADDRESS_LABEL_MAX, type SavedAddressField } from "@/lib/account/address-schema";
import {
  ADDRESS_AREA_MAX,
  ADDRESS_CITY_MAX,
  ADDRESS_NOTES_MAX,
  ADDRESS_STREET_MAX,
  RECIPIENT_NAME_MAX,
} from "@/lib/checkout/checkout-schema";
import { AccountFormError, AccountSubmitButton } from "./account-form-parts";

const MAX_LENGTH: Partial<Record<SavedAddressField, number>> = {
  label: ADDRESS_LABEL_MAX,
  recipientName: RECIPIENT_NAME_MAX,
  addressStreet: ADDRESS_STREET_MAX,
  addressArea: ADDRESS_AREA_MAX,
  addressCity: ADDRESS_CITY_MAX,
  addressNotes: ADDRESS_NOTES_MAX,
};

/** Focus order for the first invalid field (FR-025). */
const FIELD_ORDER: SavedAddressField[] = [
  "label",
  "recipientName",
  "recipientPhone",
  "addressStreet",
  "addressArea",
  "addressCity",
  "addressNotes",
];

function fieldId(field: SavedAddressField): string {
  return `address-${field}`;
}

type SavedAddressFormProps = {
  /** Edit mode when set. */
  addressId?: string;
  defaults: Partial<Record<SavedAddressField, string>>;
};

/**
 * Add or edit a saved address (specs/009-user-profile US2, FR-009, contracts/ui-account.md
 * "SavedAddressForm"). The same fields, limits and messages as checkout's delivery details, plus
 * an optional label. A successful save redirects to the account page; an address that is gone
 * redirects there too, with a notice.
 */
export function SavedAddressForm({ addressId, defaults }: SavedAddressFormProps) {
  const t = useTranslations("account");
  const tCheckout = useTranslations("checkout");
  const locale = useLocale();
  const [state, formAction] = useActionState<AccountActionState, FormData>(
    addressId ? updateAddressAction : createAddressAction,
    INITIAL_ACCOUNT_ACTION_STATE,
  );

  const values = state.status === "error" && state.values ? { ...defaults, ...state.values } : defaults;
  const fieldErrors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const formError = state.status === "error" ? state.formError : undefined;

  useEffect(() => {
    if (state.status !== "error") return;
    const first = FIELD_ORDER.find((field) => fieldErrors[field]);
    if (first) document.getElementById(fieldId(first))?.focus();
    // Run once per answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.nonce]);

  function errorText(field: SavedAddressField): string | null {
    const key = fieldErrors[field];
    if (!key) return null;
    if (key === "tooLong") return tCheckout("errors.tooLong", { max: MAX_LENGTH[field] ?? 0 });
    if (key === "required" || key === "singleLine" || key === "invalidPhone") return tCheckout(`errors.${key}`);
    return tCheckout("errors.required");
  }

  function field(name: SavedAddressField) {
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
      {addressId ? <input type="hidden" name="addressId" value={addressId} /> : null}

      {formError ? (
        <AccountFormError focusKey={state.nonce}>
          {formError === "limit" ? t("notices.limit", { max: SAVED_ADDRESS_LIMIT }) : t("errors.unexpected")}
        </AccountFormError>
      ) : null}

      <TextField label={t("addressForm.label")} name="label" field={field("label")} hint={t("addressForm.labelHint")} dir="auto" />

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 font-display text-xl text-foreground">{tCheckout("recipient.heading")}</legend>
        <TextField label={tCheckout("recipient.name")} name="recipientName" field={field("recipientName")} autoComplete="name" dir="auto" />
        <TextField
          label={tCheckout("recipient.phone")}
          name="recipientPhone"
          field={field("recipientPhone")}
          hint={tCheckout("recipient.phoneHint")}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
        />
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 font-display text-xl text-foreground">{tCheckout("address.heading")}</legend>
        <TextField
          label={tCheckout("address.street")}
          name="addressStreet"
          field={field("addressStreet")}
          autoComplete="address-line1"
          dir="auto"
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label={tCheckout("address.area")} name="addressArea" field={field("addressArea")} autoComplete="address-level3" dir="auto" />
          <TextField label={tCheckout("address.city")} name="addressCity" field={field("addressCity")} autoComplete="address-level2" dir="auto" />
        </div>
        <TextAreaField label={tCheckout("address.notes")} name="addressNotes" field={field("addressNotes")} hint={tCheckout("address.notesHint")} />
      </fieldset>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <AccountSubmitButton label={t("addressForm.submit")} pendingLabel={t("addressForm.submitting")} />
        <Link
          href="/account#addresses"
          className="inline-flex min-h-11 items-center justify-center px-3 font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("addressForm.cancel")}
        </Link>
      </div>
    </form>
  );
}
