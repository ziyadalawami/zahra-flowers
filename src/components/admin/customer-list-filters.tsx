import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Input } from "@/components/ui/input";
import { getPathname, Link } from "@/i18n/navigation";
import { CUSTOMER_SORTS, type CustomerSort } from "@/lib/admin/customer-rules";
import { cn } from "@/lib/utils";
import { SubmitButton } from "./submit-button";

type CustomerListFiltersProps = {
  /** The typed search text, shown back in the field (also when refused). */
  rawQ?: string;
  /** The active search, kept by the sort links. */
  q?: string;
  sort: CustomerSort;
  queryTooLong: boolean;
  maxLength: number;
};

const SORT_LINK_CLASSES =
  "label-text relative inline-flex min-h-11 items-center rounded-md border px-4 transition-colors duration-150";

/**
 * Search by name or email and the three sort orders (specs/019-admin-customers-formatting FR-008–
 * FR-010, contracts/ui-customers.md): a GET form and links, so both work without JavaScript
 * and stay in the address. With JavaScript `next/form` loads the list in place and the button
 * shows "Searching…" (UX audit 2026-11-30). Changing the search or the sort returns to page 1.
 */
export function CustomerListFilters({ rawQ, q, sort, queryTooLong, maxLength }: CustomerListFiltersProps) {
  const t = useTranslations("admin.customers");
  const tCommon = useTranslations("admin.common");
  const locale = useLocale();
  const sortQuery = sort === "joined" ? {} : { sort };

  return (
    <div data-slot="customer-list-filters" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-6">
      {/* Its own name, so screen readers can tell it from the header's search (UX audit
          2026-11-30, axe "landmark-unique"). */}
      <Form action={getPathname({ locale, href: "/admin/customers" })} role="search" aria-label={t("search.region")} className="flex flex-col gap-2">
        <label htmlFor="customer-search" className="text-sm font-medium text-foreground">
          {t("search.label")}
        </label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Input
            id="customer-search"
            type="search"
            name="q"
            defaultValue={rawQ ?? ""}
            placeholder={t("search.placeholder")}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={queryTooLong || undefined}
            aria-describedby={queryTooLong ? "customer-search-error" : undefined}
            className="sm:max-w-md"
          />
          {sort === "joined" ? null : <input type="hidden" name="sort" value={sort} />}
          <SubmitButton pendingLabel={tCommon("searching")}>{t("search.submit")}</SubmitButton>
          {rawQ ? (
            <Link
              href={{ pathname: "/admin/customers", query: sortQuery }}
              className="relative inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline"
            >
              {t("search.clear")}
              <PendingLinkIndicator />
            </Link>
          ) : null}
        </div>
        {queryTooLong ? (
          <p id="customer-search-error" role="alert" className="text-sm text-destructive">
            {t("errors.queryTooLong", { max: maxLength })}
          </p>
        ) : null}
      </Form>

      <nav aria-label={t("sort.label")}>
        <ul className="flex flex-wrap gap-2">
          {CUSTOMER_SORTS.map((option) => {
            const current = option === sort;
            return (
              <li key={option}>
                <Link
                  href={{
                    pathname: "/admin/customers",
                    query: { ...(q ? { q } : {}), ...(option === "joined" ? {} : { sort: option }) },
                  }}
                  aria-current={current ? "true" : undefined}
                  data-slot="customer-sort"
                  className={cn(
                    SORT_LINK_CLASSES,
                    current
                      ? "border-primary bg-secondary text-foreground"
                      : "border-border bg-card text-foreground hover:border-primary hover:text-primary",
                  )}
                >
                  {t(`sort.${option}`)}
                  <PendingLinkIndicator />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
