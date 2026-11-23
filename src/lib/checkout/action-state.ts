import type { CheckoutErrorKey, CheckoutField } from "./checkout-schema";
import type { CouponChange } from "./order-rules";

/** Form values echoed after an error: the details fields plus two saved-address controls. */
export type CheckoutFormValueKey = CheckoutField | "addressSource" | "saveAddress";

/** Form-level errors, translation keys under `checkout.errors` (contracts/routes.md). */
export type CheckoutFormError =
  | "cartEmpty"
  | "confirmationRequired"
  | "cartChanged"
  | "deliveryDateUnavailable"
  | "pendingLimit"
  | "dailyLimit"
  /** Card payment can't take this total (specs/018-discount-coupons FR-017). */
  | "cardNotAllowed"
  | "unexpected";

/** Product names in the page's language, per kind of change (FR-018). */
export type CheckoutChanges = {
  removed: string[];
  added: string[];
  quantityChanged: string[];
  priceChanged: string[];
  /** The delivery fee or the slot's times changed since review (specs/012-delivery-slots-fee R7). */
  feeChanged?: boolean;
  slotTimesChanged?: boolean;
  /** The coupon no longer gives the reviewed discount (specs/018-discount-coupons FR-012). */
  couponChanged?: CouponChange;
};

/** `/checkout?notice=`: why "Place order" sent the customer back (012 research R5). */
export const SLOT_NOTICES = ["slotFull", "slotOff", "slotTooLate"] as const;

export type SlotNotice = (typeof SLOT_NOTICES)[number];

export function parseSlotNotice(value: unknown): SlotNotice | null {
  return typeof value === "string" && (SLOT_NOTICES as readonly string[]).includes(value) ? (value as SlotNotice) : null;
}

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
      /**
       * Everything typed, echoed back so nothing is lost (FR-009), including the saved-address
       * source and "Save to my addresses" (specs/009-user-profile research R6).
       */
      values?: Partial<Record<CheckoutFormValueKey, string>>;
      changes?: CheckoutChanges;
    };

export const INITIAL_CHECKOUT_ACTION_STATE: CheckoutActionState = { status: "idle" };
