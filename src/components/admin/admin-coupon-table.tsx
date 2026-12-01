import { getFormatter, getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { formatCalendarDay, formatCount } from "@/lib/locale-format";
import type { CouponStatus } from "@/lib/coupons/coupon-rules";
import type { AdminCouponRow } from "@/lib/coupons/coupon-admin-store";

const STATUS_BADGE = {
  active: "muted",
  disabled: "muted",
  expired: "warning",
  usedUp: "destructive-outline",
} as const satisfies Record<CouponStatus, string>;

/** The coupon's status as a badge with its name (specs/018-discount-coupons contracts/ui-coupons.md). */
export async function CouponStatusBadge({ status }: { status: CouponStatus }) {
  const t = await getTranslations("admin.coupons.status");
  return (
    <Badge
      variant={STATUS_BADGE[status]}
      data-slot="coupon-status"
      data-status={status}
      className={status === "active" ? "border-success/30 bg-card text-success" : undefined}
    >
      {t(status)}
    </Badge>
  );
}

/**
 * The coupon list (specs/018-discount-coupons FR-018, FR-019a, contracts/ui-coupons.md
 * "AdminCouponTable"): cards on phones, a table from `md`. The use count links to the order list
 * filtered by the code, cancelled orders included.
 */
export async function AdminCouponTable({ rows, filtered }: { rows: readonly AdminCouponRow[]; filtered: boolean }) {
  const t = await getTranslations("admin.coupons");
  const tCommon = await getTranslations("admin.common");
  const format = await getFormatter();

  if (rows.length === 0) {
    return (
      <p role="status" className="rounded-lg border border-border bg-card p-6 text-muted-foreground">
        {filtered ? t("emptyFiltered") : t("empty")}
      </p>
    );
  }

  const code = (row: AdminCouponRow) => (
    <bdi dir="ltr" className="font-medium text-foreground">
      {row.code}
    </bdi>
  );
  const value = (row: AdminCouponRow) =>
    row.kind === "PERCENTAGE"
      ? t("value.percentage", { percent: row.percent ?? 0 })
      : t.rich("value.fixed", { amount: () => <Price amountMinor={row.amountMinor ?? 0} /> });
  const money = (minor: number | null) =>
    minor === null ? <span className="text-muted-foreground">{t("none")}</span> : <Price amountMinor={minor} />;
  const expires = (row: AdminCouponRow) => formatCalendarDay(format, row.expiresOn);
  const uses = (row: AdminCouponRow) => (
    <Link
      href={{ pathname: "/admin/orders", query: { coupon: row.code } }}
      // The name starts with the visible "3 of 50", so voice control can use what is shown (WCAG 2.5.3).
      aria-label={t("usesLink", { code: row.code, uses: formatCount(format, row.uses), limit: formatCount(format, row.usageLimit) })}
      data-slot="coupon-uses"
      className="relative inline-flex min-h-11 items-center font-medium text-primary tabular-nums underline-offset-4 hover:underline"
    >
      {t("usesOf", { uses: formatCount(format, row.uses), limit: formatCount(format, row.usageLimit) })}
      <PendingLinkIndicator />
    </Link>
  );
  const editLink = (row: AdminCouponRow) => (
    <Link
      href={`/admin/coupons/${row.id}`}
      aria-label={tCommon("editNamed", { name: row.code })}
      className="label-text relative inline-flex min-h-11 items-center rounded-md border border-border px-4 transition-colors duration-150 hover:border-primary hover:text-primary"
    >
      {tCommon("edit")}
      <PendingLinkIndicator />
    </Link>
  );

  return (
    <div data-slot="admin-coupon-list">
      <ul aria-label={t("listLabel")} className="flex flex-col gap-3 md:hidden">
        {rows.map((row) => (
          <li
            key={row.id}
            data-slot="admin-coupon-row"
            data-code={row.code}
            className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              {code(row)}
              <CouponStatusBadge status={row.status} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{t("columns.value")}</dt>
              <dd className="text-foreground">{value(row)}</dd>
              <dt className="text-muted-foreground">{t("columns.maxDiscount")}</dt>
              <dd className="text-foreground">{money(row.maxDiscountMinor)}</dd>
              <dt className="text-muted-foreground">{t("columns.minOrder")}</dt>
              <dd className="text-foreground">{money(row.minOrderMinor)}</dd>
              <dt className="text-muted-foreground">{t("columns.expiresOn")}</dt>
              <dd className="text-foreground">{expires(row)}</dd>
              <dt className="text-muted-foreground">{t("columns.perCustomer")}</dt>
              <dd className="text-foreground tabular-nums">{formatCount(format, row.perCustomerLimit)}</dd>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {uses(row)}
              {editLink(row)}
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
        <table className="w-full text-start text-sm">
          <caption className="sr-only">{t("listLabel")}</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              {(["code", "value", "maxDiscount", "minOrder", "expiresOn", "uses", "perCustomer", "status"] as const).map(
                (column) => (
                  <th key={column} scope="col" className="label-text px-4 py-3 text-start font-normal">
                    {t(`columns.${column}`)}
                  </th>
                ),
              )}
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">{tCommon("edit")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.id} data-slot="admin-coupon-row" data-code={row.code}>
                <td className="px-4 py-2">{code(row)}</td>
                <td className="px-4 py-2 text-foreground">{value(row)}</td>
                <td className="px-4 py-2 text-foreground">{money(row.maxDiscountMinor)}</td>
                <td className="px-4 py-2 text-foreground">{money(row.minOrderMinor)}</td>
                <td className="px-4 py-2 text-foreground">{expires(row)}</td>
                <td className="px-4 py-2">{uses(row)}</td>
                <td className="px-4 py-2 text-foreground tabular-nums">{formatCount(format, row.perCustomerLimit)}</td>
                <td className="px-4 py-2">
                  <CouponStatusBadge status={row.status} />
                </td>
                <td className="px-4 py-2">{editLink(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
