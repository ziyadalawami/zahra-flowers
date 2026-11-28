import { CartIcon } from "@/components/icons/cart-icon";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** Checkout with nothing to order (specs/007-checkout FR-004). */
export async function CheckoutEmpty() {
  const t = await getTranslations("checkout.empty");
  return (
    <section
      data-slot="checkout-empty"
      className="mx-auto flex max-w-md flex-col items-center gap-4 py-8 text-center"
    >
      <CartIcon className="size-10 text-primary" />
      <h2 className="font-display text-2xl text-foreground">{t("title")}</h2>
      <p className="text-muted-foreground">{t("message")}</p>
      <Button asChild>
        <Link href="/shop" className="relative">
          {t("shopLink")}
          <PendingLinkIndicator />
        </Link>
      </Button>
    </section>
  );
}
