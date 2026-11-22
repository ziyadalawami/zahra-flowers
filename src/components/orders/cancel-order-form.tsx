"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { cancelOrderAction, type CancelOrderState } from "@/app/[locale]/orders/[orderNumber]/actions";
import { AccountFormError, AccountSubmitButton } from "@/components/account/account-form-parts";

const INITIAL_STATE: CancelOrderState = { status: "idle" };

type CancelOrderFormProps = {
  orderNumber: string;
  displayNumber: string;
  /** The delivery date and slot, already formatted by the page for the confirmation text. */
  deliveryDate: string;
  slot: string | null;
  /** A paid card order: the confirmation promises a refund by hand (specs/015-card-payments FR-018). */
  paid?: boolean;
};

/**
 * "Cancel order" on the customer's own Pending order, in two steps
 * (specs/013-order-tracking-cancel FR-012–FR-013, research R6, contracts/ui-order-tracking.md
 * "CancelOrderForm"): the first post (`intent=review`) answers `confirm`, which shows the question
 * with "Yes, cancel order" (`intent=confirm`) and "Keep order" (`intent=keep`). Works without
 * JavaScript; a confirmed cancellation redirects back to the order page with a notice.
 */
export function CancelOrderForm(props: CancelOrderFormProps) {
  const t = useTranslations("orders.cancel");
  const tPayment = useTranslations("orders.payment");
  const locale = useLocale();
  const [state, formAction] = useActionState<CancelOrderState, FormData>(cancelOrderAction, INITIAL_STATE);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const confirming = state.status === "confirm";

  useEffect(() => {
    if (confirming) titleRef.current?.focus();
  }, [confirming, state.nonce]);

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="orderNumber" value={props.orderNumber} />
    </>
  );

  if (confirming) {
    return (
      <form
        key={state.nonce}
        action={formAction}
        role="group"
        aria-labelledby="cancel-order-title"
        data-slot="cancel-order-confirm"
        className="flex flex-col gap-4 rounded-sm border border-destructive/30 bg-card p-4 sm:p-6"
      >
        {hidden}
        <h2 id="cancel-order-title" ref={titleRef} tabIndex={-1} className="font-display text-2xl text-foreground">
          {t("confirmTitle")}
        </h2>
        <p className="text-foreground">
          {t.rich("confirmBody", {
            orderNumber: props.displayNumber,
            number: (chunks) => (
              <bdi dir="ltr" className="tabular-nums">
                {chunks}
              </bdi>
            ),
            date: props.deliveryDate,
            hasSlot: props.slot ? "yes" : "no",
            slot: props.slot ?? "",
          })}
        </p>
        {props.paid ? (
          <p data-slot="cancel-refund-note" className="text-foreground">
            {tPayment("refundNote")}
          </p>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          <AccountSubmitButton
            label={t("confirm")}
            pendingLabel={t("pending")}
            name="intent"
            value="confirm"
            variant="destructive"
            size="default"
          />
          <AccountSubmitButton label={t("keep")} pendingLabel={t("keep")} name="intent" value="keep" variant="outline" size="default" />
        </div>
      </form>
    );
  }

  return (
    <form key={state.nonce} action={formAction} data-slot="cancel-order-form" className="flex flex-col items-start gap-3">
      {hidden}
      {state.status === "error" ? <AccountFormError focusKey={state.nonce}>{t("error")}</AccountFormError> : null}
      {/* The first step only asks, so its pending state keeps the label (with the spinner). */}
      <AccountSubmitButton label={t("button")} pendingLabel={t("button")} name="intent" value="review" variant="outline" size="default" />
    </form>
  );
}
