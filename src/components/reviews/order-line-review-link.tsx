import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { reviewStatusKey, type ReviewStatusValue } from "@/lib/reviews/review-status";

/**
 * Under a line of a Delivered order (specs/017-product-reviews FR-025, research R14): "Write a
 * review", or "Your review: {status}" once there is one. Both open the review page.
 */
export async function OrderLineReviewLink({
  productSlug,
  productName,
  status,
}: {
  productSlug: string;
  productName: string;
  status: ReviewStatusValue | null;
}) {
  const t = await getTranslations("orders.review");
  const tStatus = await getTranslations("reviews.status");
  const statusText = status ? tStatus(reviewStatusKey(status)) : null;
  return (
    <Link
      href={`/reviews/${productSlug}`}
      data-slot="order-line-review-link"
      aria-label={
        statusText ? t("yoursFor", { product: productName, status: statusText }) : t("writeFor", { product: productName })
      }
      className="relative inline-flex min-h-11 w-fit items-center text-sm font-medium text-primary underline underline-offset-4 hover:text-foreground"
    >
      {statusText ? t("yours", { status: statusText }) : t("write")}
      <PendingLinkIndicator />
    </Link>
  );
}
