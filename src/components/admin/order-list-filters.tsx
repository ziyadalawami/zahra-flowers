import Form from "next/form";
import { useLocale, useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { getPathname } from "@/i18n/navigation";
import { ORDER_STATUSES, orderStatusKey, type OrderStatusValue } from "@/lib/checkout/order-status";
import { DELIVERY_SLOT_KEYS, slotParam, type SlotParam } from "@/lib/checkout/delivery-slots";
import { SubmitButton } from "./submit-button";

type OrderListFiltersProps = {
  status?: OrderStatusValue;
  q?: string;
  /** Delivery date and slot filters (specs/012-delivery-slots-fee FR-023). */
  date?: string;
  slot?: SlotParam | "none";
  /** Payment status filter (specs/015-card-payments FR-021). */
  payment?: "paid" | "unpaid" | "failed";
  /** Coupon code filter (specs/018-discount-coupons FR-019a). */
  coupon?: string;
  /** True when `q` isn't an order number; the field shows the error. */
  invalidNumber: boolean;
};

const RADIO_CLASSES =
  "label-text inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-4 transition-colors duration-150 has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

/**
 * The order list's status filter and number search (specs/008-admin-panel FR-018, research R12):
 * a GET form, so it works without JavaScript and the choice stays in the address. With JavaScript
 * `next/form` loads the list in place and the button shows "Searching…" (UX audit 2026-11-30).
 */
export function OrderListFilters({ status, q, date, slot, payment, coupon, invalidNumber }: OrderListFiltersProps) {
  const t = useTranslations("admin.orders");
  const tCommon = useTranslations("admin.common");
  const locale = useLocale();
  const tSlots = useTranslations("delivery.slots");
  const options: { value: string; label: string }[] = [
    { value: "", label: t("status.all") },
    ...ORDER_STATUSES.map((value) => ({ value, label: t(`status.${orderStatusKey(value)}`) })),
  ];

  return (
    <Form
      action={getPathname({ locale, href: "/admin/orders" })}
      data-slot="order-list-filters" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-6">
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
      <div className="grid gap-4 sm:grid-cols-3 sm:max-w-3xl">
        <div className="flex flex-col gap-2">
          <label htmlFor="order-date" className="text-sm font-medium text-foreground">
            {t("filters.date")}
          </label>
          <Input id="order-date" type="date" name="date" defaultValue={date ?? ""} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="order-slot" className="text-sm font-medium text-foreground">
            {t("filters.slot")}
          </label>
          <select
            id="order-slot"
            name="slot"
            defaultValue={slot ?? ""}
            className="min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground focus-visible:border-primary"
          >
            <option value="">{t("filters.slotAny")}</option>
            {DELIVERY_SLOT_KEYS.map((key) => (
              <option key={key} value={slotParam(key)}>
                {tSlots(slotParam(key))}
              </option>
            ))}
            <option value="none">{t("filters.slotNone")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="order-payment" className="text-sm font-medium text-foreground">
            {t("filters.payment")}
          </label>
          <select
            id="order-payment"
            name="payment"
            defaultValue={payment ?? ""}
            className="min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground focus-visible:border-primary"
          >
            <option value="">{t("filters.paymentAny")}</option>
            <option value="paid">{t("payment.status.paid")}</option>
            <option value="unpaid">{t("payment.status.unpaid")}</option>
            <option value="failed">{t("payment.status.failed")}</option>
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="order-coupon" className="text-sm font-medium text-foreground">
            {t("filters.coupon")}
          </label>
          <Input
            id="order-coupon"
            name="coupon"
            dir="ltr"
            defaultValue={coupon ?? ""}
            maxLength={64}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </div>
      </div>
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
          <SubmitButton pendingLabel={tCommon("searching")}>{t("search.submit")}</SubmitButton>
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
    </Form>
  );
}
