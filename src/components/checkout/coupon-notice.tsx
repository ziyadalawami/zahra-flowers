import { CircleAlertIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { CouponRefusalReason } from "@/lib/coupons/coupon-rules";
import { formatStorePrice } from "@/lib/money";

/**
 * Shown on the review page when the draft's coupon no longer applies (specs/018-discount-coupons
 * FR-012, contracts/ui-coupons.md "CouponNotice"): the summary already leaves the discount out,
 * and the coupon field below offers "Remove". The reason wording matches the apply errors.
 */
export async function CouponNotice({
  code,
  reason,
  minimumMinor,
  shortfallMinor,
  currency,
}: {
  code: string;
  reason: CouponRefusalReason;
  minimumMinor?: number;
  shortfallMinor?: number;
  currency: string;
}) {
  const t = await getTranslations("checkout.coupon");
  const format = await getFormatter();
  const reasonText =
    reason === "belowMinimum"
      ? t("reasons.belowMinimum", {
          minimum: formatStorePrice(format, minimumMinor ?? 0, currency),
          shortfall: formatStorePrice(format, shortfallMinor ?? 0, currency),
        })
      : t(`reasons.${reason}`);
  return (
    <Alert role="status" variant="destructive" data-slot="coupon-no-longer-applies">
      <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
      <AlertDescription>
        {t.rich("noLongerApplies", {
          code: () => <bdi dir="ltr">{code}</bdi>,
          reason: reasonText,
        })}
      </AlertDescription>
    </Alert>
  );
}
