import type { CheckoutErrorKey, CheckoutField } from "./checkout-schema";

/** Form-level errors, translation keys under `checkout.errors` (contracts/routes.md). */
export type CheckoutFormError =
  | "cartEmpty"
  | "confirmationRequired"
  | "cartChanged"
  | "deliveryDateUnavailable"
  | "pendingLimit"
  | "dailyLimit"
  | "unexpected";

/** Product names in the page's language, per kind of change (FR-018). */
export type CheckoutChanges = {
  removed: string[];
  added: string[];
  quantityChanged: string[];
  priceChanged: string[];
};

/**
 * Result of the checkout Server Actions (specs/007-checkout contracts/routes.md). Success is a
 * redirect, so only errors come back. Serializable; never contains a price the server trusts.
 */
export type CheckoutActionState =
  | { status: "idle"; nonce?: undefined }
  | {
      status: "error";
      /** Unique per answer, so the form can react to a repeated identical error. */
      nonce: string;
      formError?: CheckoutFormError;
      fieldErrors?: Partial<Record<CheckoutField, CheckoutErrorKey>>;
      /** Everything typed, echoed back so nothing is lost (FR-009). */
      values?: Partial<Record<CheckoutField, string>>;
      changes?: CheckoutChanges;
    };

export const INITIAL_CHECKOUT_ACTION_STATE: CheckoutActionState = { status: "idle" };
