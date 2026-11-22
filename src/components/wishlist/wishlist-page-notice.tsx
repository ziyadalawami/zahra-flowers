import { getTranslations } from "next-intl/server";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Link } from "@/i18n/navigation";
import type { WishlistPageNotice as Notice } from "@/lib/wishlist/page-notice";

/**
 * The result of a plain (no-JavaScript) form post on the wishlist page (specs/016-wishlist
 * FR-016, research R6): the action redirects back with `?notice=` and the product, and this shows
 * it. Hydrated forms use the shared notice instead.
 */
export async function WishlistPageNotice({ notice, productName }: { notice: Notice; productName: string | null }) {
  const t = await getTranslations("wishlist");
  const isError = notice !== "moved" && notice !== "removed";
  const text = isError
    ? t(`errors.${notice}`)
    : productName
      ? t(notice === "moved" ? "status.moved" : "status.removed", { name: productName })
      : null;
  if (!text) return null;
  return (
    <Alert role="status" variant={isError ? "destructive" : "success"} data-slot="wishlist-page-notice">
      <AlertDescription>
        {text}{" "}
        {notice === "moved" ? (
          <Link href="/cart" className="font-medium text-primary underline underline-offset-4">
            {t("status.viewCart")}
          </Link>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
