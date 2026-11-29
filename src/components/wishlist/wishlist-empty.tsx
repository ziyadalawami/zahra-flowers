import { HeartIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** The empty wishlist (specs/016-wishlist FR-017): how to save products and a way to the shop. */
export async function WishlistEmpty() {
  const t = await getTranslations("wishlist.empty");
  return (
    <div data-slot="wishlist-empty" className="empty-enter mx-auto flex max-w-md flex-col items-center gap-4 py-8 text-center">
      <HeartIcon aria-hidden="true" strokeWidth={1.25} className="size-10 text-primary" />
      <h2 className="font-display text-2xl text-foreground">{t("title")}</h2>
      <p className="text-muted-foreground">{t("body")}</p>
      <Button asChild>
        <Link href="/shop">{t("shop")}</Link>
      </Button>
    </div>
  );
}
