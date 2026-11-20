import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Link } from "@/i18n/navigation";
import { SAVED_ADDRESS_LIMIT } from "@/lib/account/address-rules";
import type { CheckoutAddressNotice as Notice } from "@/lib/checkout/checkout-schema";

/**
 * What happened to "Save to my addresses", above the summary (specs/009-user-profile US3-4,
 * US3-5, contracts/ui-account.md "CheckoutAddressNotice"). Checkout always continues.
 */
export async function CheckoutAddressNotice({ notice }: { notice: Notice }) {
  const t = await getTranslations("checkout.addressNotice");
  const saved = notice === "saved";
  const Icon = saved ? CircleCheckIcon : CircleAlertIcon;
  return (
    <Alert role="status" data-slot="checkout-address-notice" className={saved ? "border-success/40" : "border-warning/50"}>
      <Icon strokeWidth={1.25} className={saved ? "text-success" : "text-warning"} aria-hidden="true" />
      <AlertDescription className="flex flex-col gap-1 text-foreground">
        <span>{notice === "notSaved" ? t("notSaved", { max: SAVED_ADDRESS_LIMIT }) : t(notice)}</span>
        {notice === "notSaved" ? (
          <Link href="/account#addresses" className="relative font-medium text-primary underline-offset-4 hover:underline">
            {t("manageLink")}
            <PendingLinkIndicator />
          </Link>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
