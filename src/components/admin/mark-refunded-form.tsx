"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { markRefundedAction } from "@/app/[locale]/admin/orders/actions";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { INITIAL_ADMIN_ACTION_STATE, type AdminActionState } from "@/lib/admin/action-state";
import { AdminNotice } from "./admin-notice";
import { SubmitButton } from "./submit-button";

type MarkRefundedFormProps = { orderId: string; orderNumber: string; total: string };

/**
 * "Mark as refunded" in two steps, the same with and without JavaScript (specs/015-card-payments
 * FR-022, contracts/ui.md "Admin"), modelled on the product delete form.
 */
export function MarkRefundedForm(props: MarkRefundedFormProps) {
  // Cancel remounts the form to clear the confirmation.
  const [resetKey, setResetKey] = useState(0);
  return <MarkRefundedSteps key={resetKey} {...props} onCancel={() => setResetKey((key) => key + 1)} />;
}

function MarkRefundedSteps({ orderId, orderNumber, total, onCancel }: MarkRefundedFormProps & { onCancel: () => void }) {
  const t = useTranslations("admin.orders.payment.refund");
  const tCommon = useTranslations("admin.common");
  const locale = useLocale();
  const headingId = useId();
  const [state, formAction] = useActionState<AdminActionState, FormData>(markRefundedAction, INITIAL_ADMIN_ACTION_STATE);
  const confirmHeadingRef = useRef<HTMLHeadingElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status === "confirm") confirmHeadingRef.current?.focus();
    else if (state.status !== "idle") noticeRef.current?.focus();
  }, [state]);

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="orderNumber" value={orderNumber} />
    </>
  );

  if (state.status === "confirm") {
    return (
      <div
        role="group"
        aria-labelledby={headingId}
        data-slot="mark-refunded-confirm"
        className="flex flex-col gap-3 rounded-sm border border-border bg-background p-4"
      >
        <h3 id={headingId} ref={confirmHeadingRef} tabIndex={-1} className="font-display text-xl text-foreground">
          {t("confirmTitle")}
        </h3>
        <p className="text-foreground">{t("confirmBody", { total })}</p>
        <form action={formAction} className="flex flex-wrap gap-3">
          {hidden}
          <SubmitButton name="intent" value="confirm" pendingLabel={tCommon("confirming")}>
            {t("confirm")}
          </SubmitButton>
          <Button asChild variant="outline">
            <Link
              href={`/admin/orders/${orderNumber}`}
              onClick={(event) => {
                event.preventDefault();
                onCancel();
              }}
            >
              {tCommon("cancel")}
            </Link>
          </Button>
        </form>
      </div>
    );
  }

  const notice =
    state.status === "stale"
      ? t("stale")
      : state.status === "forbidden"
        ? tCommon("forbidden")
        : state.status === "error"
          ? tCommon("genericError")
          : null;

  return (
    <form action={formAction} data-slot="mark-refunded-form" className="flex flex-col items-start gap-3">
      {hidden}
      {notice ? (
        <AdminNotice ref={noticeRef} tone="error">
          {notice}
        </AdminNotice>
      ) : null}
      <SubmitButton name="intent" value="review" variant="outline" pendingLabel={t("button")}>
        {t("button")}
      </SubmitButton>
    </form>
  );
}
