"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { saveCouponAction, type CouponFormActionData } from "@/app/[locale]/admin/coupons/actions";
import { Input } from "@/components/ui/input";
import { INITIAL_ADMIN_ACTION_STATE, type AdminActionState } from "@/lib/admin/action-state";
import type { CouponKindValue } from "@/lib/coupons/coupon-rules";
import type { CouponInputErrorKey, CouponInputField } from "@/lib/coupons/coupon-schemas";
import { cn } from "@/lib/utils";
import { AdminNotice } from "./admin-notice";
import { SubmitButton } from "./submit-button";

type State = AdminActionState<CouponFormActionData>;

/** The form's starting values as input text (amounts through `formatMinorForInput`). */
export type CouponEditorValues = Record<CouponInputField, string>;

export type CouponEditorProps = {
  initial: CouponEditorValues;
  /** Present when editing. */
  coupon?: { id: string; version: number; hasOrders: boolean };
};

/**
 * Create or edit a coupon (specs/018-discount-coupons FR-018, FR-020–FR-023, contracts/
 * ui-coupons.md "CouponForm (admin)"). The type is a pair of native radios; CSS `:has()` shows
 * only the chosen type's fields, so it works before hydration and without JavaScript, and the
 * server ignores the other type's values anyway. After an error the typed values come back.
 */
export function CouponEditorForm({ initial, coupon }: CouponEditorProps) {
  const t = useTranslations("admin.coupons");
  const tCommon = useTranslations("admin.common");
  const locale = useLocale();
  const [state, formAction] = useActionState<State, FormData>(saveCouponAction, INITIAL_ADMIN_ACTION_STATE);
  const noticeRef = useRef<HTMLDivElement>(null);
  const typed = state.data?.values;
  const fieldErrors = (state.fieldErrors ?? {}) as Partial<Record<CouponInputField, CouponInputErrorKey>>;
  const locked = coupon?.hasOrders ?? false;

  useEffect(() => {
    if (state.status === "idle") return;
    const first = Object.keys(fieldErrors)[0];
    if (state.status === "invalid" && first) document.getElementById(inputId(first))?.focus();
    else noticeRef.current?.focus();
    // Run once per answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.nonce]);

  const notice =
    state.status === "stale"
      ? t("stale")
      : state.status === "invalid"
        ? tCommon("fixErrors")
        : state.status === "forbidden"
          ? tCommon("forbidden")
          : state.status === "error"
            ? tCommon("genericError")
            : null;

  const value = (name: CouponInputField) => typed?.[name] ?? initial[name];
  const kind: CouponKindValue = value("kind") === "FIXED_AMOUNT" ? "FIXED_AMOUNT" : "PERCENTAGE";

  function field(name: CouponInputField, label: string, hint: string | null, input: (props: FieldProps) => ReactNode) {
    const error = fieldErrors[name];
    const describedBy = [hint ? `${inputId(name)}-hint` : null, error ? `${inputId(name)}-error` : null].filter(Boolean).join(" ");
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={inputId(name)} className="text-sm font-medium text-foreground">
          {label}
        </label>
        {input({
          id: inputId(name),
          name,
          defaultValue: value(name),
          "aria-invalid": error ? true : undefined,
          "aria-describedby": describedBy || undefined,
        })}
        {hint ? (
          <p id={`${inputId(name)}-hint`} className="text-sm text-muted-foreground">
            {hint}
          </p>
        ) : null}
        {error ? (
          <p id={`${inputId(name)}-error`} data-slot="coupon-field-error" className="text-sm font-medium text-destructive">
            {t(`errors.${error}`)}
          </p>
        ) : null}
      </div>
    );
  }

  // Plain text inputs for `field` (a helper called inside its render callbacks, not a component).
  const text = (props: FieldProps, extra: Partial<ComponentProps<typeof Input>> = {}) => (
    <Input type="text" dir="ltr" autoComplete="off" className="sm:max-w-56" {...props} {...extra} />
  );

  return (
    <form
      key={state.nonce ?? "initial"}
      action={formAction}
      noValidate
      data-slot="coupon-editor"
      className="group/kind flex max-w-2xl flex-col gap-6"
    >
      <input type="hidden" name="locale" value={locale} />
      {coupon ? (
        <>
          <input type="hidden" name="id" value={coupon.id} />
          {/* The version the form was opened with: a save over a newer one is refused (FR-023). */}
          <input type="hidden" name="version" value={coupon.version} />
        </>
      ) : null}
      {notice ? (
        <AdminNotice ref={noticeRef} tone="error">
          {notice}
        </AdminNotice>
      ) : null}

      <div className="flex flex-col gap-6 rounded-lg border border-border bg-card p-4 sm:p-6">
        {locked ? (
          <p data-slot="coupon-locked" className="text-sm text-muted-foreground">
            {t("form.lockedWhenUsed")}
          </p>
        ) : null}
        {field("code", t("form.code"), t("form.codeHint"), (props) => (
          <Input
            type="text"
            dir="ltr"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={64}
            readOnly={locked}
            className="sm:max-w-xs read-only:bg-muted"
            {...props}
          />
        ))}

        <fieldset className="flex flex-col gap-3" aria-describedby={fieldErrors.kind ? `${inputId("kind")}-error` : undefined}>
          <legend className="mb-2 text-sm font-medium text-foreground">{t("form.kind")}</legend>
          {locked ? <input type="hidden" name="kind" value={kind} /> : null}
          <div className="flex flex-wrap gap-3">
            {(["PERCENTAGE", "FIXED_AMOUNT"] as const).map((option) => (
              <label
                key={option}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-full border border-input bg-card px-4 text-foreground",
                  "has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:border-primary",
                  locked ? "opacity-70" : "cursor-pointer",
                )}
              >
                <input
                  type="radio"
                  name={locked ? "kindLocked" : "kind"}
                  value={option}
                  id={option === kind ? inputId("kind") : undefined}
                  defaultChecked={option === kind}
                  disabled={locked}
                  data-kind={option === "FIXED_AMOUNT" ? "fixed" : "percentage"}
                  className="size-4 shrink-0 accent-primary"
                />
                {option === "PERCENTAGE" ? t("form.percentage") : t("form.fixedAmount")}
              </label>
            ))}
          </div>
          {fieldErrors.kind ? (
            <p id={`${inputId("kind")}-error`} className="text-sm font-medium text-destructive">
              {t(`errors.${fieldErrors.kind}`)}
            </p>
          ) : null}
        </fieldset>

        {/* Shown while "Percentage" is chosen (a CSS `:has()` rule, so no JavaScript needed). */}
        <div data-slot="coupon-percentage-fields" className="flex flex-col gap-6 group-has-[[data-kind=fixed]:checked]/kind:hidden">
          {field("percent", t("form.percent"), t("form.percentHint"), (props) => text(props, { inputMode: "numeric", className: "sm:max-w-32" }))}
          {field("maxDiscount", t("form.maxDiscount"), t("form.maxDiscountHint"), (props) => text(props, { inputMode: "decimal" }))}
        </div>
        <div data-slot="coupon-fixed-fields" className="hidden flex-col gap-6 group-has-[[data-kind=fixed]:checked]/kind:flex">
          {field("amount", t("form.amount"), t("form.amountHint"), (props) => text(props, { inputMode: "decimal" }))}
        </div>

        {field("minOrder", t("form.minOrder"), t("form.minOrderHint"), (props) => text(props, { inputMode: "decimal" }))}
        {field("expiresOn", t("form.expiresOn"), t("form.expiresOnHint"), (props) => (
          <Input type="date" className="sm:max-w-56" {...props} />
        ))}
        <div className="grid gap-6 sm:grid-cols-2">
          {field("usageLimit", t("form.usageLimit"), t("form.usageLimitHint"), (props) => text(props, { inputMode: "numeric", className: "sm:max-w-40" }))}
          {field("perCustomerLimit", t("form.perCustomerLimit"), null, (props) => text(props, { inputMode: "numeric", className: "sm:max-w-40" }))}
        </div>
      </div>

      <div>
        <SubmitButton pendingLabel={tCommon("saving")}>{coupon ? t("form.save") : t("form.create")}</SubmitButton>
      </div>
    </form>
  );
}

type FieldProps = {
  id: string;
  name: string;
  defaultValue: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

function inputId(name: string): string {
  return `coupon-${name}`;
}
