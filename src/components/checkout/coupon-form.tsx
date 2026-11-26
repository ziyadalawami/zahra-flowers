"use client";

import { CircleCheckIcon, LoaderCircleIcon } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { applyCouponAction } from "@/app/[locale]/checkout/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { INITIAL_COUPON_STATE, type CouponActionState } from "@/lib/coupons/action-state";
import { formatStorePrice } from "@/lib/money";
import { retryAfterMinutes } from "@/lib/auth/throttle";

export type CouponPageNotice = "applied" | "replaced" | "removed";

type CouponFormProps = {
  checkoutKey: string;
  currency: string;
  /** The coupon that applies now, with the discount it gives on this cart. */
  applied: { code: string; amountMinor: number } | null;
  /** The code of a draft coupon that no longer applies, so it can still be removed (FR-012). */
  removable?: string | null;
  /** From `?coupon=` after a redirect (contracts/routes.md "Review page"). */
  notice: CouponPageNotice | null;
};

/**
 * The coupon field on the review page (specs/018-discount-coupons FR-007–FR-011, contracts/
 * ui-coupons.md "CouponForm"). One form with two submit buttons: Apply comes first, so Enter in
 * the field applies. The action is passed straight to `useActionState`, so it works without
 * JavaScript; a refusal remounts the form with the typed code and the error under the field.
 */
export function CouponForm({ checkoutKey, currency, applied, removable = null, notice }: CouponFormProps) {
  const t = useTranslations("checkout.coupon");
  const locale = useLocale();
  const format = useFormatter();
  const [state, formAction] = useActionState<CouponActionState, FormData>(applyCouponAction, INITIAL_COUPON_STATE);
  const inputRef = useRef<HTMLInputElement>(null);

  const error = state.status === "error" ? (state.fieldError ?? state.formError) : undefined;
  useEffect(() => {
    if (state.status === "error") inputRef.current?.focus();
  }, [state]);

  const price = (minor: number | undefined) => formatStorePrice(format, minor ?? 0, currency);
  const errorText =
    error === "belowMinimum" && state.status === "error"
      ? t("errors.belowMinimum", { minimum: price(state.minimumMinor), shortfall: price(state.shortfallMinor) })
      : error === "tooManyAttempts" && state.status === "error"
        ? t("errors.tooManyAttempts", { minutes: retryAfterMinutes(state.retryAfterSeconds ?? 0) })
        : error
          ? t(`errors.${error}`)
          : null;

  return (
    <form
      key={state.nonce ?? "idle"}
      action={formAction}
      data-slot="coupon-form"
      aria-labelledby="coupon-heading"
      className="flex flex-col gap-3"
    >
      <h2 id="coupon-heading" className="font-display text-2xl text-foreground">
        {t("heading")}
      </h2>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="checkoutKey" value={checkoutKey} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="coupon-code">{t("label")}</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            ref={inputRef}
            id="coupon-code"
            name="code"
            dir="ltr"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={64}
            defaultValue={state.status === "error" ? state.code : ""}
            aria-invalid={state.status === "error" && state.fieldError ? true : undefined}
            aria-describedby={errorText ? "coupon-error" : undefined}
            className="sm:max-w-xs"
          />
          <CouponSubmit intent="apply" label={t("apply")} pendingLabel={t("applying")} variant="outline" />
        </div>
      </div>

      {/* Errors and notices are announced, with or without JavaScript (contracts/ui-coupons.md). */}
      <div aria-live="polite" className="flex flex-col gap-2">
        {errorText ? (
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p id="coupon-error" data-slot="coupon-error" className="text-sm font-medium text-destructive">
              {errorText}
            </p>
            {error === "belowMinimum" ? (
              <Link href="/shop" data-slot="coupon-keep-shopping" className="relative text-sm font-medium text-primary underline-offset-4 hover:underline">
                {t("keepShopping")}
                <PendingLinkIndicator />
              </Link>
            ) : null}
          </div>
        ) : notice ? (
          <p data-slot="coupon-notice" className="text-sm text-muted-foreground">
            {t(`notice.${notice}`)}
          </p>
        ) : null}
      </div>

      {applied ? (
        <div
          data-slot="coupon-applied"
          className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border bg-card p-4"
        >
          <span className="inline-flex items-start gap-2 text-foreground">
            <CircleCheckIcon strokeWidth={1.25} className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
            <span>
              {t.rich("applied", {
                code: () => <bdi dir="ltr" className="font-medium">{applied.code}</bdi>,
                amount: price(applied.amountMinor),
              })}
            </span>
          </span>
          <CouponSubmit intent="remove" label={t("remove")} pendingLabel={t("removing")} variant="ghost" />
        </div>
      ) : removable ? (
        <div data-slot="coupon-stale" className="flex flex-wrap items-center justify-between gap-3">
          <bdi dir="ltr" className="font-medium text-muted-foreground line-through">
            {removable}
          </bdi>
          <CouponSubmit intent="remove" label={t("remove")} pendingLabel={t("removing")} variant="ghost" />
        </div>
      ) : null}
    </form>
  );
}

function CouponSubmit({
  intent,
  label,
  pendingLabel,
  variant,
}: {
  intent: "apply" | "remove";
  label: string;
  pendingLabel: string;
  variant: "outline" | "ghost";
}) {
  const { pending, data } = useFormStatus();
  const mine = pending && data?.get("intent") === intent;
  return (
    <Button type="submit" name="intent" value={intent} variant={variant} disabled={pending} aria-busy={mine}>
      {mine ? <LoaderCircleIcon strokeWidth={1.25} className="animate-spin" aria-hidden="true" /> : null}
      {mine ? pendingLabel : label}
    </Button>
  );
}
