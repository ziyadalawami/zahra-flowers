import { CartIcon } from "@/components/icons/cart-icon";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";

/** The empty cart (specs/006-shopping-cart FR-013): a short message and a way back to the shop. */
export async function CartEmpty() {
  const t = await getTranslations("cart.empty");
  return (
    <EmptyState
      slot="cart-empty"
      icon={CartIcon}
      title={t("title")}
      body={t("body")}
      actionLabel={t("shop")}
      actionHref="/shop"
    />
  );
}
