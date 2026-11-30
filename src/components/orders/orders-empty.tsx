import { PackageIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** "My orders" before the first order (specs/007-checkout FR-024a). */
export async function OrdersEmpty() {
  const t = await getTranslations("orders.empty");
  return (
    <section
      data-slot="orders-empty"
      className="empty-enter mx-auto flex max-w-md flex-col items-center gap-4 py-8 text-center"
    >
      <PackageIcon aria-hidden="true" strokeWidth={1.25} className="size-10 text-primary" />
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
