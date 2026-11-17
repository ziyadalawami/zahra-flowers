import { CircleAlertIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Link } from "@/i18n/navigation";
import { MAX_ORDERS_PER_DAY, MAX_PENDING_ORDERS, type OrderLimitError } from "@/lib/checkout/order-rules";

/** Shown instead of the form when an order limit is reached (specs/007-checkout FR-020a). */
export async function OrderLimitNotice({ kind }: { kind: OrderLimitError }) {
  const t = await getTranslations("checkout.limits");
  return (
    <Alert role="status" data-slot="order-limit-notice">
      <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
      <AlertTitle>{t("title")}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <p>{kind === "pendingLimit" ? t("pending", { max: MAX_PENDING_ORDERS }) : t("daily", { max: MAX_ORDERS_PER_DAY })}</p>
        <p className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/orders" className="relative font-medium text-primary">
            {t("ordersLink")}
            <PendingLinkIndicator />
          </Link>
          <Link href="/contact" className="relative font-medium text-primary">
            {t("contactLink")}
            <PendingLinkIndicator />
          </Link>
        </p>
      </AlertDescription>
    </Alert>
  );
}
