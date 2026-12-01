"use client";

import { CircleAlertIcon, LoaderCircleIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { saveCheckoutDetailsAction } from "@/app/[locale]/checkout/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextField } from "./address-fields";
import { DeliveryDateField, type DeliveryDateOptions } from "./delivery-date-field";
import { DeliverySlotField, type SlotOption } from "./delivery-slot-field";
import { useCheckoutFormErrorText, type FieldState } from "./field-parts";
import { GiftMessageField } from "./gift-message-field";
import {
  INITIAL_CHECKOUT_ACTION_STATE,
  type CheckoutActionState,
  type CheckoutFormValueKey,
} from "@/lib/checkout/action-state";
import {
  ADDRESS_AREA_MAX,
  ADDRESS_CITY_MAX,
  ADDRESS_NOTES_MAX,
  ADDRESS_STREET_MAX,
  GIFT_MESSAGE_MAX,
  RECIPIENT_NAME_MAX,
} from "@/lib/checkout/field-limits";
import type { CheckoutErrorKey, CheckoutField } from "@/lib/checkout/checkout-schema";
import type { AvailabilityMap } from "@/lib/checkout/delivery-slots";

const MAX_LENGTH: Partial<Record<CheckoutField, number>> = {
  recipientName: RECIPIENT_NAME_MAX,
  addressStreet: ADDRESS_STREET_MAX,
  addressArea: ADDRESS_AREA_MAX,
  addressCity: ADDRESS_CITY_MAX,
  addressNotes: ADDRESS_NOTES_MAX,
  giftMessage: GIFT_MESSAGE_MAX,
};

/** Focus order for the first invalid field (FR-009). */
const FIELD_ORDER: CheckoutField[] = [
  "recipientName",
  "recipientPhone",
  "addressStreet",
  "addressArea",
  "addressCity",
  "addressNotes",
  "deliveryDate",
  "deliverySlot",
  "giftMessage",
];

export function checkoutFieldId(field: CheckoutField): string {
  return `checkout-${field}`;
}

/** Ids the saved address picker updates with JavaScript (specs/009-user-profile research R6). */
export const ADDRESS_SOURCE_INPUT_ID = "checkout-addressSource";
export const SAVE_ADDRESS_ROW_ID = "checkout-saveAddress-row";

type CheckoutDetailsFormProps = {
  /** The saved draft, as form text; `recipientIsBuyer` is "on" when ticked. */
  defaults: Partial<Record<CheckoutFormValueKey, string>>;
  accountName: string;
  /** The profile phone, filled in with the name by "I'm the recipient" (specs/009-user-profile FR-008). */
  accountPhone: string | null;
  /**
   * Whether the recipient and address came from a saved address or are new; only a new address
   * can be saved with "Save to my addresses" (specs/009-user-profile FR-017, research R6).
   */
  addressSource: "saved" | "new";
  /** Formatted first and last allowed dates, for the range error. */
  dateRange: { earliest: string; latest: string };
  /** The allowed dates and the same-day hint, computed on the server from the store's clock. */
  date: DeliveryDateOptions;
  /** The three slots and every slot's status on every allowed date (specs/012-delivery-slots-fee R8). */
  slots: SlotOption[];
  availability: AvailabilityMap;
};

/**
 * Step 1 of checkout (specs/007-checkout US1, FR-005–FR-009, contracts/ui-checkout.md
 * "CheckoutDetailsForm"). The action is passed straight to `useActionState` with the locale in a
 * hidden field, so the form works before hydration and without JavaScript. After an error every
 * value comes back as the default, so nothing typed is lost, and focus moves to the first invalid
 * field.
 */
export function CheckoutDetailsForm({
  defaults,
  accountName,
  accountPhone,
  addressSource,
  dateRange,
  date,
  slots,
  availability,
}: CheckoutDetailsFormProps) {
  const t = useTranslations("checkout");
  const locale = useLocale();
  const [state, formAction] = useActionState<CheckoutActionState, FormData>(
    saveCheckoutDetailsAction,
    INITIAL_CHECKOUT_ACTION_STATE,
  );
  const formErrorText = useCheckoutFormErrorText();
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const formErrorRef = useRef<HTMLDivElement>(null);

  const values = state.status === "error" && state.values ? { ...defaults, ...state.values } : defaults;
  const fieldErrors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const formError = state.status === "error" ? state.formError : undefined;

  useEffect(() => {
    if (state.status !== "error") return;
    const first = FIELD_ORDER.find((field) => fieldErrors[field]);
    if (first) {
      document.getElementById(checkoutFieldId(first))?.focus();
    } else if (formError) {
      formErrorRef.current?.focus();
    }
    // Run once per answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.nonce]);

  function errorText(field: CheckoutField, key: CheckoutErrorKey | undefined): string | null {
    switch (key) {
      case undefined:
        return null;
      case "tooLong":
        return t("errors.tooLong", { max: MAX_LENGTH[field] ?? 0 });
      case "dateOutOfRange":
        return t("errors.dateOutOfRange", dateRange);
      default:
        return t(`errors.${key}`);
    }
  }

  function field(name: CheckoutField): FieldState {
    return {
      id: checkoutFieldId(name),
      errorId: `${checkoutFieldId(name)}-error`,
      error: errorText(name, fieldErrors[name]),
      defaultValue: values[name] ?? "",
    };
  }

  // A remount on every answer re-applies `defaultValue`s after React resets the form.
  const formKey = state.status === "error" ? state.nonce : "initial";

  return (
    <form key={formKey} action={formAction} noValidate data-slot="checkout-details" className="flex flex-col gap-10">
      <input type="hidden" name="locale" value={locale} />

      {formError ? (
        <Alert ref={formErrorRef} tabIndex={-1} role="alert" variant="destructive">
          <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
          <AlertDescription>{formErrorText(formError)}</AlertDescription>
        </Alert>
      ) : null}

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 font-display text-2xl text-foreground">{t("recipient.heading")}</legend>
        <label className="flex min-h-11 items-center gap-3 text-foreground">
          <input
            type="checkbox"
            name="recipientIsBuyer"
            defaultChecked={values.recipientIsBuyer === "on"}
            onChange={(event) => {
              const input = nameRef.current;
              if (event.target.checked && input && input.value.trim() === "") input.value = accountName;
              const phone = phoneRef.current;
              if (event.target.checked && accountPhone && phone && phone.value.trim() === "") phone.value = accountPhone;
            }}
            className="size-5 shrink-0 accent-primary"
          />
          {t("recipient.isBuyer")}
        </label>
        <TextField label={t("recipient.name")} name="recipientName" field={field("recipientName")} inputRef={nameRef} autoComplete="name" />
        <TextField
          label={t("recipient.phone")}
          name="recipientPhone"
          field={field("recipientPhone")}
          inputRef={phoneRef}
          hint={t("recipient.phoneHint")}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
        />
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 font-display text-2xl text-foreground">{t("address.heading")}</legend>
        <TextField label={t("address.street")} name="addressStreet" field={field("addressStreet")} autoComplete="address-line1" />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label={t("address.area")} name="addressArea" field={field("addressArea")} autoComplete="address-level3" />
          <TextField label={t("address.city")} name="addressCity" field={field("addressCity")} autoComplete="address-level2" />
        </div>
        <TextAreaField label={t("address.notes")} name="addressNotes" field={field("addressNotes")} hint={t("address.notesHint")} />
        <input type="hidden" id={ADDRESS_SOURCE_INPUT_ID} name="addressSource" defaultValue={values.addressSource ?? addressSource} />
        <div id={SAVE_ADDRESS_ROW_ID} hidden={(values.addressSource ?? addressSource) !== "new"}>
          <label className="flex min-h-11 items-center gap-3 text-foreground">
            <input type="checkbox" name="saveAddress" defaultChecked={values.saveAddress === "on"} className="size-5 shrink-0 accent-primary" />
            {t("saveAddress")}
          </label>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 font-display text-2xl text-foreground">{t("date.heading")}</legend>
        <DeliveryFields
          dateField={field("deliveryDate")}
          slotField={field("deliverySlot")}
          options={date}
          slots={slots}
          availability={availability}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 font-display text-2xl text-foreground">{t("gift.heading")}</legend>
        <GiftMessageField field={field("giftMessage")} />
      </fieldset>

      <SubmitButton label={t("submit")} pendingLabel={t("submitting")} />
    </form>
  );
}

/**
 * The date and slot fields with the chosen date as their own state, so choosing a date re-renders
 * only these two. A re-render of the whole form would re-apply `defaultValue`s, resetting the
 * hidden `addressSource` that the saved address picker sets in the DOM.
 */
function DeliveryFields({
  dateField,
  slotField,
  options,
  slots,
  availability,
}: {
  dateField: FieldState;
  slotField: FieldState;
  options: DeliveryDateOptions;
  slots: SlotOption[];
  availability: AvailabilityMap;
}) {
  // The date the slot field shows availability for; follows the picker once hydrated.
  const [chosenDate, setChosenDate] = useState(dateField.defaultValue);
  return (
    <>
      <DeliveryDateField field={dateField} options={options} onChange={setChosenDate} />
      <DeliverySlotField field={slotField} slots={slots} availability={availability} date={chosenDate} />
    </>
  );
}

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="w-full sm:w-auto sm:self-start">
      {pending ? <LoaderCircleIcon strokeWidth={1.25} className="animate-spin" aria-hidden="true" /> : null}
      {pending ? pendingLabel : label}
    </Button>
  );
}
