import { CartIcon } from "@/components/icons/cart-icon";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** The empty cart (specs/006-shopping-cart FR-013): a short message and a way back to the shop. */
export async function CartEmpty() {
  const t = await getTranslations("cart.empty");
  return (
    <div data-slot="cart-empty" className="empty-enter mx-auto flex max-w-md flex-col items-center gap-4 py-8 text-center">
      <CartIcon className="size-10 text-primary" />
      <h2 className="font-display text-2xl text-foreground">{t("title")}</h2>
      <p className="text-muted-foreground">{t("body")}</p>
      <Button asChild>
        <Link href="/shop">{t("shop")}</Link>
      </Button>
    </div>
  );
}
