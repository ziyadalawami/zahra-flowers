import { getFormatter, getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { AdminCustomerRow } from "@/lib/admin/customer-admin-store";
import { env } from "@/lib/env";
import { formatCount, formatDate } from "@/lib/locale-format";
import { CustomerLabels } from "./customer-labels";

type AdminCustomerTableProps = {
  rows: readonly AdminCustomerRow[];
  /** The active search, for the no-match message. */
  query?: string;
  /** Where "Clear search" goes (the list without `q`, keeping the sort). */
  clearHref: { pathname: "/admin/customers"; query: Record<string, string> };
};

/**
 * The customer list (specs/019-admin-customers-formatting FR-004–FR-007, contracts/ui-customers.md):
 * cards on phones, a table on wider screens. Each name links to the customer page.
 */
export async function AdminCustomerTable({ rows, query, clearHref }: AdminCustomerTableProps) {
  const t = await getTranslations("admin.customers");
  const format = await getFormatter();

  if (rows.length === 0) {
    return (
      <div role="status" data-slot="admin-customer-empty" className="flex flex-col items-start gap-3 rounded-lg border border-border bg-card p-6 text-muted-foreground">
        <p>{query ? t.rich("noMatch", { query, term: (chunks) => <bdi>{chunks}</bdi> }) : t("empty")}</p>
        {query ? (
          <Link href={clearHref} className="relative inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">
            {t("search.clear")}
            <PendingLinkIndicator />
          </Link>
        ) : null}
      </div>
    );
  }

  const items = rows.map((row) => ({
    ...row,
    joined: formatDate(format, row.createdAt, env.STORE_TIME_ZONE),
    orders: formatCount(format, row.orderCount),
  }));

  const nameLink = (item: (typeof items)[number]) => (
    <Link
      href={`/admin/customers/${item.id}`}
      className="relative inline-flex min-h-11 items-center font-medium break-words text-primary underline-offset-4 hover:underline"
    >
      <bdi>{item.name}</bdi>
      <PendingLinkIndicator />
    </Link>
  );

  return (
    <div data-slot="admin-customer-list">
      {/* Phones: cards. */}
      <ul aria-label={t("listLabel")} className="flex flex-col gap-3 sm:hidden">
        {items.map((item) => (
          <li
            key={item.id}
            data-slot="admin-customer-row"
            data-customer-email={item.email}
            className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              {nameLink(item)}
              <CustomerLabels isAdmin={item.isAdmin} emailVerified={item.emailVerified} />
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{t("columns.email")}</dt>
              <dd className="min-w-0 break-words text-foreground">
                <bdi dir="ltr">{item.email}</bdi>
              </dd>
              <dt className="text-muted-foreground">{t("columns.joined")}</dt>
              <dd data-slot="customer-joined" className="text-foreground">{item.joined}</dd>
              <dt className="text-muted-foreground">{t("columns.orders")}</dt>
              <dd data-slot="customer-orders" className="text-foreground tabular-nums">{item.orders}</dd>
              <dt className="text-muted-foreground">{t("columns.spent")}</dt>
              <dd data-slot="customer-spent" className="text-foreground tabular-nums">
                <Price amountMinor={item.spentMinor} />
              </dd>
            </dl>
          </li>
        ))}
      </ul>

      {/* Wider screens: a table. */}
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-card sm:block">
        <table className="w-full text-start text-sm">
          <caption className="sr-only">{t("columns.caption")}</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th scope="col" className="label-caps px-4 py-3 text-start font-normal">{t("columns.name")}</th>
              <th scope="col" className="label-caps px-4 py-3 text-start font-normal">{t("columns.email")}</th>
              <th scope="col" className="label-caps px-4 py-3 text-start font-normal">{t("columns.joined")}</th>
              <th scope="col" className="label-caps px-4 py-3 text-end font-normal">{t("columns.orders")}</th>
              <th scope="col" className="label-caps px-4 py-3 text-end font-normal">{t("columns.spent")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((item) => (
              <tr key={item.id} data-slot="admin-customer-row" data-customer-email={item.email}>
                <td className="max-w-64 px-4 py-1">
                  <span className="flex flex-wrap items-center gap-2">
                    {nameLink(item)}
                    <CustomerLabels isAdmin={item.isAdmin} emailVerified={item.emailVerified} />
                  </span>
                </td>
                <td className="max-w-64 px-4 py-3 break-words text-foreground">
                  <bdi dir="ltr">{item.email}</bdi>
                </td>
                <td data-slot="customer-joined" className="px-4 py-3 whitespace-nowrap text-foreground">{item.joined}</td>
                <td data-slot="customer-orders" className="px-4 py-3 text-end text-foreground tabular-nums">{item.orders}</td>
                <td data-slot="customer-spent" className="px-4 py-3 text-end whitespace-nowrap text-foreground tabular-nums">
                  <Price amountMinor={item.spentMinor} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
