import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { COUPON_LIST_STATUSES, type CouponListQuery } from "@/lib/coupons/coupon-schemas";

const SELECT_CLASSES =
  "min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground focus-visible:border-primary sm:w-auto";

/** Status and code search for the coupon list: a plain GET form, so it works without JavaScript. */
export async function CouponListFilters({ query }: { query: CouponListQuery }) {
  const t = await getTranslations("admin.coupons");
  const filtered = Boolean(query.status || query.q);
  return (
    <div className="flex flex-col gap-2">
      <form
        method="get"
        aria-label={t("filters.label")}
        data-slot="coupon-list-filters"
        className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-end sm:p-6"
      >
        <div className="flex flex-1 flex-col gap-2">
          <label htmlFor="coupon-search" className="text-sm font-medium text-foreground">
            {t("filters.search")}
          </label>
          <Input
            id="coupon-search"
            type="search"
            name="q"
            dir="ltr"
            defaultValue={query.q ?? ""}
            maxLength={32}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="coupon-status" className="text-sm font-medium text-foreground">
            {t("filters.status")}
          </label>
          <select id="coupon-status" name="status" defaultValue={query.status ?? ""} className={SELECT_CLASSES}>
            <option value="">{t("filters.all")}</option>
            {COUPON_LIST_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`status.${status}`)}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit">{t("filters.apply")}</Button>
      </form>
      {filtered ? (
        <Link
          href="/admin/coupons"
          className="relative inline-flex min-h-11 items-center self-start text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("filters.clear")}
          <PendingLinkIndicator />
        </Link>
      ) : null}
    </div>
  );
}
