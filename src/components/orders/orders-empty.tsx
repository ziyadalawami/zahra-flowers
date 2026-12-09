import { PackageIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/empty-state";

/** "My orders" before the first order (specs/007-checkout FR-024a). */
export async function OrdersEmpty() {
  const t = await getTranslations("orders.empty");
  return (
    <EmptyState
      slot="orders-empty"
      icon={PackageIcon}
      title={t("title")}
      body={t("message")}
      actionLabel={t("shopLink")}
      actionHref="/shop"
    />
  );
}
