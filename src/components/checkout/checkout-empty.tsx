import { CartIcon } from "@/components/icons/cart-icon";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";

/** Checkout with nothing to order (specs/007-checkout FR-004). */
export async function CheckoutEmpty() {
  const t = await getTranslations("checkout.empty");
  return (
    <EmptyState
      slot="checkout-empty"
      icon={CartIcon}
      title={t("title")}
      body={t("message")}
      actionLabel={t("shopLink")}
      actionHref="/shop"
    />
  );
}
