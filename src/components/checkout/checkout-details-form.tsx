"use client";

import { CircleAlertIcon, LoaderCircleIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, type ComponentProps, type Ref } from "react";
import { useFormStatus } from "react-dom";
import { saveCheckoutDetailsAction } from "@/app/[locale]/checkout/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DeliveryDateField, type DeliveryDateOptions } from "./delivery-date-field";
import { FieldError, useCheckoutFormErrorText, type FieldState } from "./field-parts";
import { GiftMessageField } from "./gift-message-field";
import { INITIAL_CHECKOUT_ACTION_STATE, type CheckoutActionState } from "@/lib/checkout/action-state";
import {
  ADDRESS_AREA_MAX,
  ADDRESS_CITY_MAX,
  ADDRESS_NOTES_MAX,
  ADDRESS_STREET_MAX,
  GIFT_MESSAGE_MAX,
  RECIPIENT_NAME_MAX,
  type CheckoutErrorKey,
  type CheckoutField,
} from "@/lib/checkout/checkout-schema";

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
  "giftMessage",
];

export function checkoutFieldId(field: CheckoutField): string {
  return `checkout-${field}`;
}

type CheckoutDetailsFormProps = {
  /** The saved draft, as form text; `recipientIsBuyer` is "on" when ticked. */
  defaults: Partial<Record<CheckoutField, string>>;
  accountName: string;
  /** Formatted first and last allowed dates, for the range error. */
  dateRange: { earliest: string; latest: string };
  /** The allowed dates and the cut-off, computed on the server from the store's clock. */
  date: DeliveryDateOptions;
};

/**
 * Step 1 of checkout (specs/007-checkout US1, FR-005–FR-009, contracts/ui-checkout.md
 * "CheckoutDetailsForm"). The action is passed straight to `useActionState` with the locale in a
 * hidden field, so the form works before hydration and without JavaScript. After an error every
 * value comes back as the default, so nothing typed is lost, and focus moves to the first invalid
 * field.
 */
export function CheckoutDetailsForm({ defaults, accountName, dateRange, date }: CheckoutDetailsFormProps) {
  const t = useTranslations("checkout");
  const locale = useLocale();
  const [state, formAction] = useActionState<CheckoutActionState, FormData>(
    saveCheckoutDetailsAction,
    INITIAL_CHECKOUT_ACTION_STATE,
  );
  const formErrorText = useCheckoutFormErrorText();
  const nameRef = useRef<HTMLInputElement>(null);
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
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 font-display text-2xl text-foreground">{t("date.heading")}</legend>
        <DeliveryDateField field={field("deliveryDate")} options={date} />
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-5 font-display text-2xl text-foreground">{t("gift.heading")}</legend>
        <GiftMessageField field={field("giftMessage")} />
      </fieldset>

      <SubmitButton label={t("submit")} pendingLabel={t("submitting")} />
    </form>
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

type TextFieldProps = {
  label: string;
  name: CheckoutField;
  field: FieldState;
  hint?: string;
  inputRef?: Ref<HTMLInputElement>;
} & Pick<ComponentProps<"input">, "type" | "inputMode" | "autoComplete" | "dir">;

function TextField({ label, name, field, hint, inputRef, ...inputProps }: TextFieldProps) {
  const hintId = hint ? `${field.id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={field.id}>{label}</Label>
      <Input
        ref={inputRef}
        id={field.id}
        name={name}
        defaultValue={field.defaultValue}
        aria-invalid={field.error ? true : undefined}
        aria-describedby={[hintId, field.error ? field.errorId : undefined].filter(Boolean).join(" ") || undefined}
        {...inputProps}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <FieldError id={field.errorId} error={field.error} />
    </div>
  );
}

function TextAreaField({ label, name, field, hint }: { label: string; name: CheckoutField; field: FieldState; hint?: string }) {
  const hintId = hint ? `${field.id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={field.id}>{label}</Label>
      <Textarea
        id={field.id}
        name={name}
        dir="auto"
        rows={3}
        defaultValue={field.defaultValue}
        aria-invalid={field.error ? true : undefined}
        aria-describedby={[hintId, field.error ? field.errorId : undefined].filter(Boolean).join(" ") || undefined}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <FieldError id={field.errorId} error={field.error} />
    </div>
  );
}
