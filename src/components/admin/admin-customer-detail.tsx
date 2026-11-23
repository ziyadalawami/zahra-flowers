import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Price } from "@/components/catalog/price";
import type { AdminCustomerDetail as CustomerDetail } from "@/lib/admin/customer-admin-store";
import { env } from "@/lib/env";
import { formatCount, formatDate } from "@/lib/locale-format";
import { CustomerLabels } from "./customer-labels";

type AdminCustomerDetailProps = {
  customer: CustomerDetail;
  /** The order table and its page links, rendered by the page. */
  orders: ReactNode;
};

const LANGUAGES = ["en", "ar"] as const;

/**
 * One customer's details, figures and orders (specs/019-admin-customers-formatting FR-011,
 * FR-012, FR-022, contracts/ui-customers.md). Only the listed fields: no saved addresses,
 * sessions or payment details.
 */
export async function AdminCustomerDetail({ customer, orders }: AdminCustomerDetailProps) {
  const t = await getTranslations("admin.customers.detail");
  const tLanguages = await getTranslations("admin.customers.languages");
  const format = await getFormatter();
  const language = LANGUAGES.find((code) => code === customer.locale);

  return (
    <div data-slot="admin-customer-detail" className="flex flex-col gap-6">
      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="customer-details" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:p-6">
          <h2 id="customer-details" className="text-xl text-foreground">
            {t("details")}
          </h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">{t("name")}</dt>
            <dd className="min-w-0 break-words text-foreground">
              <bdi>{customer.name}</bdi>
            </dd>
            <dt className="text-muted-foreground">{t("email")}</dt>
            <dd className="min-w-0 break-words text-foreground">
              <bdi dir="ltr">{customer.email}</bdi>
            </dd>
            <dt className="text-muted-foreground">{t("phone")}</dt>
            <dd data-slot="customer-phone" className="text-foreground">
              {customer.phone ? <bdi dir="ltr">{customer.phone}</bdi> : <span className="text-muted-foreground">{t("phoneNotGiven")}</span>}
            </dd>
            <dt className="text-muted-foreground">{t("joined")}</dt>
            <dd data-slot="customer-joined" className="text-foreground">
              {formatDate(format, customer.createdAt, env.STORE_TIME_ZONE)}
            </dd>
            <dt className="text-muted-foreground">{t("language")}</dt>
            <dd data-slot="customer-language" className="text-foreground">
              {language ? <bdi>{tLanguages(language)}</bdi> : customer.locale}
            </dd>
            {customer.isAdmin || !customer.emailVerified ? (
              <>
                <dt className="text-muted-foreground">{t("labels")}</dt>
                <dd>
                  <CustomerLabels isAdmin={customer.isAdmin} emailVerified={customer.emailVerified} />
                </dd>
              </>
            ) : null}
          </dl>
        </section>

        <section aria-labelledby="customer-summary" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:p-6">
          <h2 id="customer-summary" className="text-xl text-foreground">
            {t("summary")}
          </h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">{t("orders")}</dt>
            <dd data-slot="customer-orders" className="text-foreground tabular-nums">
              {formatCount(format, customer.orderCount)}
            </dd>
            <dt className="text-muted-foreground">{t("spent")}</dt>
            <dd data-slot="customer-spent" className="flex flex-col text-foreground tabular-nums">
              <Price amountMinor={customer.spentMinor} />
              <span className="text-xs text-muted-foreground">{t("spentHint")}</span>
            </dd>
          </dl>
        </section>
      </div>

      <section aria-labelledby="customer-orders" className="flex flex-col gap-3">
        <h2 id="customer-orders" className="text-2xl text-foreground">
          {t("orders")}
        </h2>
        <p className="text-sm text-muted-foreground" data-slot="customer-orders-count">
          {t("ordersCount", { count: customer.orderCount })}
        </p>
        {orders}
      </section>
    </div>
  );
}
