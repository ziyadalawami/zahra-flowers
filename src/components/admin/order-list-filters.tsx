import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ORDER_STATUSES, orderStatusKey, type OrderStatusValue } from "@/lib/admin/order-status-rules";

type OrderListFiltersProps = {
  status?: OrderStatusValue;
  q?: string;
  /** True when `q` isn't an order number; the field shows the error. */
  invalidNumber: boolean;
};

const RADIO_CLASSES =
  "label-caps inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border border-border bg-card px-4 transition-colors duration-150 has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

/**
 * The order list's status filter and number search (specs/008-admin-panel FR-018, research R12):
 * a plain GET form, so it works without JavaScript and the choice stays in the address.
 */
export function OrderListFilters({ status, q, invalidNumber }: OrderListFiltersProps) {
  const t = useTranslations("admin.orders");
  const options: { value: string; label: string }[] = [
    { value: "", label: t("status.all") },
    ...ORDER_STATUSES.map((value) => ({ value, label: t(`status.${orderStatusKey(value)}`) })),
  ];

  return (
    <form method="get" data-slot="order-list-filters" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-foreground">{t("status.legend")}</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((option) => (
            <label key={option.value || "all"} className={RADIO_CLASSES}>
              <input
                type="radio"
                name="status"
                value={option.value}
                defaultChecked={(status ?? "") === option.value}
                className="size-4 accent-primary"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <label htmlFor="order-search" className="text-sm font-medium text-foreground">
          {t("search.label")}
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input
            id="order-search"
            name="q"
            dir="ltr"
            defaultValue={q ?? ""}
            maxLength={20}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalidNumber || undefined}
            aria-describedby={invalidNumber ? "order-search-hint order-search-error" : "order-search-hint"}
            className="sm:max-w-xs"
          />
          <Button type="submit">{t("search.submit")}</Button>
        </div>
        <p id="order-search-hint" className="text-sm text-muted-foreground">
          {t("search.hint")}
        </p>
        {invalidNumber ? (
          <p id="order-search-error" role="alert" className="text-sm font-medium text-destructive">
            {t("search.invalid")}
          </p>
        ) : null}
      </div>
    </form>
  );
}
