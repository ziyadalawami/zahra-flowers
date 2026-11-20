"use client";

import { useLocale, useTranslations } from "next-intl";
import { useHydrated } from "@/components/admin/use-hydrated";
import { Button } from "@/components/ui/button";
import type { AddressFormValues } from "@/lib/account/address-rules";
import { ADDRESS_SOURCE_INPUT_ID, SAVE_ADDRESS_ROW_ID, checkoutFieldId } from "./checkout-details-form";

export type PickerAddress = {
  id: string;
  name: string;
  summary: string;
  isDefault: boolean;
  values: AddressFormValues;
};

const FIELDS: (keyof AddressFormValues)[] = [
  "recipientName",
  "recipientPhone",
  "addressStreet",
  "addressArea",
  "addressCity",
  "addressNotes",
];

/**
 * Choose a saved address at checkout (specs/009-user-profile US3, research R6,
 * contracts/ui-account.md "SavedAddressPicker"). Its own GET form, because forms can't be nested:
 * without JavaScript, "Use this address" reloads `/checkout?address=…` with the details filled;
 * with JavaScript the button is hidden and choosing a radio fills (or, for "A new address", clears)
 * the recipient and address fields at once. The delivery date and gift message are never touched.
 */
export function SavedAddressPicker({ addresses, selected }: { addresses: PickerAddress[]; selected: string }) {
  const t = useTranslations("checkout.savedAddresses");
  const locale = useLocale();
  const hydrated = useHydrated();

  function choose(value: string) {
    const address = addresses.find((item) => item.id === value);
    for (const field of FIELDS) {
      const input = document.getElementById(checkoutFieldId(field));
      if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) {
        input.value = address ? address.values[field] : "";
      }
    }
    const source = document.getElementById(ADDRESS_SOURCE_INPUT_ID);
    if (source instanceof HTMLInputElement) source.value = address ? "saved" : "new";
    const saveRow = document.getElementById(SAVE_ADDRESS_ROW_ID);
    if (saveRow) saveRow.hidden = Boolean(address);
  }

  return (
    <form method="get" action={`/${locale}/checkout`} data-slot="saved-address-picker" className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 font-display text-2xl text-foreground">{t("legend")}</legend>
        {addresses.map((address) => (
          <AddressOption key={address.id} value={address.id} selected={selected} onChoose={choose}>
            <span className="flex flex-wrap items-center gap-2">
              <span dir="auto" className="font-medium text-foreground break-words">
                {address.name}
              </span>
              {address.isDefault ? (
                <span className="label-caps rounded-sm bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">{t("default")}</span>
              ) : null}
            </span>
            <span dir="auto" className="text-sm text-muted-foreground break-words">
              {address.summary}
            </span>
          </AddressOption>
        ))}
        <AddressOption value="new" selected={selected} onChoose={choose}>
          <span className="font-medium text-foreground">{t("newAddress")}</span>
        </AddressOption>
      </fieldset>
      {hydrated ? null : (
        <Button type="submit" variant="outline" className="self-start">
          {t("useThis")}
        </Button>
      )}
    </form>
  );
}

function AddressOption({
  value,
  selected,
  onChoose,
  children,
}: {
  value: string;
  selected: string;
  onChoose: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-border bg-card p-4 transition-colors duration-150 has-[:checked]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
      <input
        type="radio"
        name="address"
        value={value}
        defaultChecked={selected === value}
        onChange={() => onChoose(value)}
        className="mt-1 size-5 shrink-0 accent-primary"
      />
      <span className="flex min-w-0 flex-col gap-1">{children}</span>
    </label>
  );
}
