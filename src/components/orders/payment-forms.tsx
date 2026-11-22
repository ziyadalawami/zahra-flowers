"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import {
  retryPaymentAction,
  switchToCashAction,
  type RetryPaymentState,
  type SwitchToCashState,
} from "@/app/[locale]/orders/[orderNumber]/actions";
import { AccountFormError, AccountSubmitButton } from "@/components/account/account-form-parts";

/**
 * The customer's two ways out of an unpaid card order (specs/015-card-payments FR-012, FR-013,
 * contracts/ui.md "Customer order page"). Both pass their action straight to `useActionState`, so
 * they work without JavaScript.
 */

const RETRY_INITIAL: RetryPaymentState = { status: "idle" };
const SWITCH_INITIAL: SwitchToCashState = { status: "idle" };

function Hidden({ orderNumber }: { orderNumber: string }) {
  const locale = useLocale();
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="orderNumber" value={orderNumber} />
    </>
  );
}

/** "Try paying again": one post that opens a new payment page. */
export function RetryPaymentForm({ orderNumber }: { orderNumber: string }) {
  const t = useTranslations("orders.payment");
  const [state, formAction] = useActionState<RetryPaymentState, FormData>(retryPaymentAction, RETRY_INITIAL);
  return (
    <form key={state.nonce} action={formAction} data-slot="retry-payment-form" className="flex flex-col items-start gap-3">
      <Hidden orderNumber={orderNumber} />
      {state.status === "error" ? <AccountFormError focusKey={state.nonce}>{t("actionError")}</AccountFormError> : null}
      <AccountSubmitButton label={t("retry")} pendingLabel={t("retrying")} size="default" />
    </form>
  );
}

/**
 * "Pay cash on delivery instead", in two steps like cancelling (research R11). The confirmation
 * says who pays how much, already formatted by the page.
 */
export function SwitchToCashForm({ orderNumber, cashNote }: { orderNumber: string; cashNote: string }) {
  const t = useTranslations("orders.payment.switch");
  const [state, formAction] = useActionState<SwitchToCashState, FormData>(switchToCashAction, SWITCH_INITIAL);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const confirming = state.status === "confirm";

  useEffect(() => {
    if (confirming) titleRef.current?.focus();
  }, [confirming, state.nonce]);

  if (confirming) {
    return (
      <form
        key={state.nonce}
        action={formAction}
        role="group"
        aria-labelledby="switch-to-cash-title"
        data-slot="switch-to-cash-confirm"
        className="flex flex-col gap-4 rounded-sm border border-border bg-card p-4 sm:p-6"
      >
        <Hidden orderNumber={orderNumber} />
        <h3 id="switch-to-cash-title" ref={titleRef} tabIndex={-1} className="font-display text-xl text-foreground">
          {t("confirmTitle")}
        </h3>
        <p className="text-foreground">{cashNote}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <AccountSubmitButton label={t("confirm")} pendingLabel={t("pending")} name="intent" value="confirm" size="default" />
          <AccountSubmitButton label={t("keep")} pendingLabel={t("keep")} name="intent" value="keep" variant="outline" size="default" />
        </div>
      </form>
    );
  }

  return (
    <form key={state.nonce} action={formAction} data-slot="switch-to-cash-form" className="flex flex-col items-start gap-3">
      <Hidden orderNumber={orderNumber} />
      {state.status === "error" ? <AccountFormError focusKey={state.nonce}>{t("error")}</AccountFormError> : null}
      <AccountSubmitButton label={t("button")} pendingLabel={t("button")} name="intent" value="review" variant="outline" size="default" />
    </form>
  );
}
