import { useTranslations } from "next-intl";
import type { CheckoutFormError } from "@/lib/checkout/action-state";
import { MAX_ORDERS_PER_DAY, MAX_PENDING_ORDERS } from "@/lib/checkout/order-rules";

/** What a checkout field needs to render its value, error and description. */
export type FieldState = {
  id: string;
  errorId: string;
  /** Translated error text, or null. */
  error: string | null;
  defaultValue: string;
};

/** Error text under a field, linked from the control with `aria-describedby` (FR-009). */
export function FieldError({ id, error }: { id: string; error: string | null }) {
  if (!error) return null;
  return (
    <p id={id} className="text-sm font-medium text-destructive">
      {error}
    </p>
  );
}

/** Translates a form-level checkout error, with the numbers some messages need. */
export function useCheckoutFormErrorText(): (error: CheckoutFormError) => string {
  const t = useTranslations("checkout");
  return (error) => {
    switch (error) {
      case "cartChanged":
        return t("changed.title");
      case "pendingLimit":
        return t("errors.pendingLimit", { max: MAX_PENDING_ORDERS });
      case "dailyLimit":
        return t("errors.dailyLimit", { max: MAX_ORDERS_PER_DAY });
      default:
        return t(`errors.${error}`);
    }
  };
}
