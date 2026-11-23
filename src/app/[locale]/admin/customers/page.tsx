import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminCustomerTable } from "@/components/admin/admin-customer-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { CustomerListFilters } from "@/components/admin/customer-list-filters";
import { PaginationLinks } from "@/components/admin/pagination-links";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { listAdminCustomers } from "@/lib/admin/customer-admin-store";
import { customerListQuerySchema, MAX_CUSTOMER_QUERY_LENGTH } from "@/lib/admin/customer-rules";
import { buildPageMetadata } from "@/lib/page-metadata";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.customers" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/admin/customers", noIndex: true });
}

/**
 * Every account with its joined date, order count and total spent, searchable and sortable
 * (specs/019-admin-customers-formatting US1, US2, FR-004–FR-010, contracts/routes.md). Read-only.
 */
export default async function AdminCustomersPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const query = customerListQuerySchema.parse(await searchParams);
  // The kept query, rebuilt from validated values (also the return path after logging in).
  const kept: Record<string, string> = {
    ...(query.q ? { q: query.q } : {}),
    ...(query.sort === "joined" ? {} : { sort: query.sort }),
  };
  const search = new URLSearchParams({ ...kept, ...(query.page > 1 ? { page: String(query.page) } : {}) }).toString();
  await requireAdmin(locale, `/admin/customers${search ? `?${search}` : ""}`);
  // Pages that read customers' orders sweep overdue card orders first (CLAUDE.md "Payments"), so the
  // statuses staff then see on a customer page match.
  await sweepOverduePayments("render");
  const t = await getTranslations({ locale, namespace: "admin.customers" });
  const result = await listAdminCustomers({ q: query.q, sort: query.sort, page: query.page });

  return (
    <>
      <AdminPageHeader title={t("title")} description={t("description")} />
      <CustomerListFilters
        rawQ={query.rawQ}
        q={query.q}
        sort={query.sort}
        queryTooLong={query.queryError === "queryTooLong"}
        maxLength={MAX_CUSTOMER_QUERY_LENGTH}
      />
      <p className="text-sm text-muted-foreground" data-slot="admin-customer-count">
        {t("count", { count: result.total })}
      </p>
      <AdminCustomerTable
        rows={result.rows}
        query={query.q}
        clearHref={{ pathname: "/admin/customers", query: query.sort === "joined" ? {} : { sort: query.sort } }}
      />
      <PaginationLinks pathname="/admin/customers" page={result.page} pageCount={result.pageCount} query={kept} />
    </>
  );
}
