import { addressFormValues, matchSavedAddress, type SavedAddressLike } from "@/lib/account/address-rules";
import type { CheckoutFormValueKey } from "./action-state";

/**
 * Which values the checkout details form starts with, and which saved address is selected
 * (specs/009-user-profile research R6). Pure, so the precedence is unit-tested:
 *   1. `?address=<own id>`: that address, plus the draft's date and gift message;
 *   2. `?address=new`: empty recipient and address, plus the draft's date and gift message;
 *   3. the checkout draft, exactly as saved (returning from the summary, FR-018);
 *   4. the default address (first visit, US3-1);
 *   5. nothing.
 * An id that isn't one of the customer's addresses is ignored. The selected radio is the explicit
 * choice, else the saved address the values match exactly, else "new".
 */

export type DraftValues = Partial<Record<CheckoutFormValueKey, string>>;

export type CheckoutAddressChoice = {
  defaults: DraftValues;
  /** A saved address id, or "new". */
  selected: string;
  addressSource: "saved" | "new";
};

export function chooseCheckoutAddress<T extends SavedAddressLike>({
  param,
  draft,
  addresses,
}: {
  param: string | "new" | undefined;
  draft: DraftValues | null;
  addresses: readonly T[];
}): CheckoutAddressChoice {
  const keepFromDraft: DraftValues = draft
    ? { deliveryDate: draft.deliveryDate ?? "", giftMessage: draft.giftMessage ?? "" }
    : {};

  const explicit = param && param !== "new" ? addresses.find((address) => address.id === param) : undefined;
  if (explicit) {
    return { defaults: { ...keepFromDraft, ...addressFormValues(explicit) }, selected: explicit.id, addressSource: "saved" };
  }
  if (param === "new") {
    return { defaults: keepFromDraft, selected: "new", addressSource: "new" };
  }

  let defaults: DraftValues = {};
  if (draft) {
    defaults = draft;
  } else {
    const fallback = addresses.find((address) => address.isDefault);
    if (fallback) defaults = addressFormValues(fallback);
  }
  const match = matchSavedAddress(defaults, addresses);
  return match
    ? { defaults, selected: match.id, addressSource: "saved" }
    : { defaults, selected: "new", addressSource: "new" };
}
