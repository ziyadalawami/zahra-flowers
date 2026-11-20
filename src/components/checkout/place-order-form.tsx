"use client";

import { CircleAlertIcon, LoaderCircleIcon } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { placeOrderAction } from "@/app/[locale]/checkout/actions";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { INITIAL_CHECKOUT_ACTION_STATE, type CheckoutActionState } from "@/lib/checkout/action-state";
import { useCheckoutFormErrorText } from "./field-parts";

type PlaceOrderFormProps = {
  checkoutKey: string;
  /** JSON of the reviewed lines and total, built on the server (research R5). */
  reviewedLines: string;
  /** The confirmation text with the total already formatted. */
  confirmLabel: string;
  /**
   * The current delivery fee as text ("Free delivery" at 0), for the "fee changed" sentence: the
   * page refreshes after a change, so this is the new fee (specs/012-delivery-slots-fee FR-014).
   */
  deliveryFeeText: string;
};

/**
 * Step 2 of checkout (specs/007-checkout FR-015a, FR-017–FR-021, contracts/ui-checkout.md
 * "PlaceOrderForm"). The box must be ticked on every visit; the server checks it, so the error is
 * the same with or without JavaScript. The form sends only the checkout key
 * and the reviewed snapshot, which the server compares and never charges. When the summary
 * refreshes with a new total, the form remounts and the box is unticked again.
 */
export function PlaceOrderForm({ checkoutKey, reviewedLines, confirmLabel, deliveryFeeText }: PlaceOrderFormProps) {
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
      className="flex flex-col gap-5"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="checkoutKey" value={checkoutKey} />
      <input type="hidden" name="reviewedLines" value={reviewedLines} />

      <label className="flex items-start gap-3 text-foreground">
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

      <PlaceOrderButton label={t("placeOrder")} pendingLabel={t("placing")} />
    </form>
  );
}

function PlaceOrderButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="w-full sm:w-auto sm:self-start">
      {pending ? <LoaderCircleIcon strokeWidth={1.25} className="animate-spin" aria-hidden="true" /> : null}
      {pending ? pendingLabel : label}
    </Button>
  );
}
