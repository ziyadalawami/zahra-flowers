"use client";

import { CircleAlertIcon, FlaskConicalIcon, LoaderCircleIcon } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { placeOrderAction } from "@/app/[locale]/checkout/actions";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { INITIAL_CHECKOUT_ACTION_STATE, type CheckoutActionState } from "@/lib/checkout/action-state";
import { cn } from "@/lib/utils";
import { useCheckoutFormErrorText } from "./field-parts";

type PlaceOrderFormProps = {
  checkoutKey: string;
  /** JSON of the reviewed lines and total, built on the server (research R5). */
  reviewedLines: string;
  /** The cash confirmation text with the total already formatted. */
  confirmLabel: string;
  /** Who pays in cash and how much ("You pay {total} in cash…"), for the cash panel. */
  cashNote: string;
  /** "You'll pay {total} now on a secure payment page." (specs/015-card-payments FR-003). */
  cardNote: string;
  /** For a gift: "The recipient pays nothing on delivery." Null when the buyer is the recipient. */
  recipientPaysNothing: string | null;
  /**
   * The current delivery fee as text ("Free delivery" at 0), for the "fee changed" sentence: the
   * page refreshes after a change, so this is the new fee (specs/012-delivery-slots-fee FR-014).
   */
  deliveryFeeText: string;
  /**
   * Whether card payment can take this total (specs/018-discount-coupons FR-017, research R10).
   * When false, only cash on delivery is offered, with `cardUnavailableNote` saying why.
   */
  cardAllowed?: boolean;
  cardUnavailableNote?: string | null;
};

/**
 * Step 2 of checkout (specs/007-checkout FR-015a, FR-017–FR-021, contracts/ui-checkout.md
 * "PlaceOrderForm"). The box must be ticked on every visit; the server checks it, so the error is
 * the same with or without JavaScript. The form sends only the checkout key
 * and the reviewed snapshot, which the server compares and never charges. When the summary
 * refreshes with a new total, the form remounts and the box is unticked again.
 */
export function PlaceOrderForm({
  checkoutKey,
  reviewedLines,
  confirmLabel,
  cashNote,
  cardNote,
  recipientPaysNothing,
  deliveryFeeText,
  cardAllowed = true,
  cardUnavailableNote = null,
}: PlaceOrderFormProps) {
  const t = useTranslations("checkout");
  const locale = useLocale();
  const format = useFormatter();
  const formErrorText = useCheckoutFormErrorText();
  const [state, formAction] = useActionState<CheckoutActionState, FormData>(placeOrderAction, INITIAL_CHECKOUT_ACTION_STATE);
  const alertRef = useRef<HTMLDivElement>(null);
  // One submission at a time: a second one queued behind a redirecting action would hold the
  // navigation back. The server is idempotent either way (checkout key, FR-020).
  const inFlight = useRef(false);
  const formError = state.status === "error" ? state.formError : undefined;

  useEffect(() => {
    inFlight.current = false;
    if (state.status === "error") alertRef.current?.focus();
  }, [state]);

  const changes = state.status === "error" ? state.changes : undefined;
  const changeGroups = changes
    ? (["removed", "added", "quantityChanged", "priceChanged"] as const).filter((kind) => changes[kind].length > 0)
    : [];

  return (
    <form
      key={reviewedLines}
      action={formAction}
      onSubmit={(event) => {
        if (inFlight.current) event.preventDefault();
        else inFlight.current = true;
      }}
      data-slot="place-order"
      className="group/payment flex flex-col gap-5"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="checkoutKey" value={checkoutKey} />
      <input type="hidden" name="reviewedLines" value={reviewedLines} />

      {/*
        Card or cash on delivery (specs/015-card-payments FR-001–FR-003, research R14). Native radios,
        and CSS `:has()` on the group shows the matching panel and button label, so the choice works
        before hydration and without JavaScript (a justified deviation from shadcn, see the plan).
      */}
      <fieldset data-slot="payment-method" className="flex flex-col gap-3">
        <legend className="mb-3 font-display text-2xl text-foreground">{t("payment.methodLegend")}</legend>
        {cardAllowed ? null : (
          <p data-slot="payment-card-unavailable" className="text-muted-foreground">
            {cardUnavailableNote}
          </p>
        )}
        {cardAllowed ? (
        <PaymentOption value="CARD" label={t("payment.card")}>
          <span data-slot="payment-card-note" className="flex flex-col gap-2 text-muted-foreground">
            <span>{cardNote}</span>
            {recipientPaysNothing ? <span>{recipientPaysNothing}</span> : null}
            <span data-slot="payment-test-mode" className="inline-flex items-start gap-2 text-sm font-medium text-foreground">
              <FlaskConicalIcon strokeWidth={1.25} className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t("payment.testModeNotice")}
            </span>
          </span>
        </PaymentOption>
        ) : null}
        <PaymentOption value="CASH_ON_DELIVERY" label={t("payment.cashOption")} defaultChecked>
          <span data-slot="payment-cash-note" className="text-muted-foreground">
            {cashNote}
          </span>
        </PaymentOption>
      </fieldset>

      <label data-slot="cod-confirm" className="flex items-start gap-3 text-foreground group-has-[[value=CARD]:checked]/payment:hidden">
        <input
          type="checkbox"
          name="codConfirmed"
          aria-required="true"
          aria-describedby={formError === "confirmationRequired" ? "place-order-error" : undefined}
          aria-invalid={formError === "confirmationRequired" ? true : undefined}
          className="mt-0.5 size-5 shrink-0 accent-primary"
        />
        <span>{confirmLabel}</span>
      </label>

      {formError ? (
        <Alert ref={alertRef} tabIndex={-1} role="alert" variant="destructive" id="place-order-error" data-slot="place-order-error">
          <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
          <AlertTitle>{formErrorText(formError)}</AlertTitle>
          {formError === "cartChanged" ? (
            <AlertDescription className="flex flex-col gap-1">
              {changeGroups.map((kind) => (
                <p key={kind}>{t(`changed.${kind}`, { names: format.list(changes?.[kind] ?? [], { type: "conjunction" }) })}</p>
              ))}
              {changes?.feeChanged ? <p>{t("changed.fee", { fee: deliveryFeeText })}</p> : null}
              {changes?.slotTimesChanged ? <p>{t("changed.slotTimes")}</p> : null}
              {changes?.couponChanged ? (
                <p data-slot="coupon-changed">{t(`errors.couponChanged.${changes.couponChanged}`)}</p>
              ) : null}
              <p>{t("changed.reviewAgain")}</p>
            </AlertDescription>
          ) : null}
          {formError === "deliveryDateUnavailable" ? (
            <AlertDescription>
              <Link href="/checkout" className="relative font-medium">
                {t("errors.chooseNewDate")}
                <PendingLinkIndicator />
              </Link>
            </AlertDescription>
          ) : null}
          {formError === "pendingLimit" || formError === "dailyLimit" ? (
            <AlertDescription className="flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/orders" className="relative font-medium">
                {t("limits.ordersLink")}
                <PendingLinkIndicator />
              </Link>
              <Link href="/contact" className="relative font-medium">
                {t("limits.contactLink")}
                <PendingLinkIndicator />
              </Link>
            </AlertDescription>
          ) : null}
        </Alert>
      ) : null}

      <PlaceOrderButton label={t("placeOrder")} cardLabel={t("placeOrderAndPay")} pendingLabel={t("placing")} />
    </form>
  );
}

/** One payment choice: the radio, its name, and the text shown only while it is chosen. */
function PaymentOption({
  value,
  label,
  defaultChecked,
  children,
}: {
  value: "CARD" | "CASH_ON_DELIVERY";
  label: string;
  defaultChecked?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      data-slot="payment-option"
      className={cn(
        "group/option flex min-h-11 cursor-pointer items-start gap-3 rounded-sm border border-input bg-card p-4 transition-colors duration-150",
        "hover:border-primary/60 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:border-primary",
      )}
    >
      <input
        type="radio"
        name="paymentMethod"
        value={value}
        defaultChecked={defaultChecked}
        className="mt-1 size-4 shrink-0 accent-primary"
      />
      <span className="flex flex-col gap-2">
        <span className="font-medium text-foreground">{label}</span>
        {/* Shown while this option is checked; hidden ones are display:none, so not read out. */}
        <span className="hidden group-has-[:checked]/option:flex">{children}</span>
      </span>
    </label>
  );
}

function PlaceOrderButton({ label, cardLabel, pendingLabel }: { label: string; cardLabel: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="w-full sm:w-auto sm:self-start">
      {pending ? <LoaderCircleIcon strokeWidth={1.25} className="animate-spin" aria-hidden="true" /> : null}
      {pending ? (
        pendingLabel
      ) : (
        <>
          {/* The label follows the chosen method; the other one is display:none (research R14). */}
          <span className="group-has-[[value=CARD]:checked]/payment:hidden">{label}</span>
          <span className="hidden group-has-[[value=CARD]:checked]/payment:inline">{cardLabel}</span>
        </>
      )}
    </Button>
  );
}
