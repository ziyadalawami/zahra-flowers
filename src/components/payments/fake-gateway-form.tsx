"use client";

import { CircleAlertIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { fakeGatewayAction, type FakeGatewayState } from "@/app/[locale]/payments/test-gateway/[sessionId]/actions";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const INITIAL_STATE: FakeGatewayState = { status: "idle" };

/**
 * The fake gateway's three buttons (specs/015-card-payments contracts/payments.md). One form with
 * an `intent` per button, passed straight to `useActionState`, so it works without JavaScript.
 */
export function FakeGatewayForm({ sessionId }: { sessionId: string }) {
  const t = useTranslations("payments.testGateway");
  const locale = useLocale();
  const [state, formAction] = useActionState<FakeGatewayState, FormData>(fakeGatewayAction, INITIAL_STATE);
  const alertRef = useRef<HTMLDivElement>(null);
  const message =
    state.status === "declined" ? t("declined") : state.status === "ended" ? t("ended") : state.status === "error" ? t("error") : null;

  useEffect(() => {
    if (message) alertRef.current?.focus();
  }, [message, state.nonce]);

  return (
    <form action={formAction} data-slot="test-gateway-form" className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="sessionId" value={sessionId} />
      {message ? (
        <Alert
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          variant="destructive"
          data-slot="test-gateway-notice"
          data-status={state.status}
        >
          <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
          <AlertTitle>{message}</AlertTitle>
        </Alert>
      ) : null}
      <GatewayButtons pay={t("pay")} decline={t("decline")} cancel={t("cancel")} />
    </form>
  );
}

function GatewayButtons({ pay, decline, cancel }: { pay: string; decline: string; cancel: string }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <Button type="submit" name="intent" value="pay" size="lg" disabled={pending}>
        {pay}
      </Button>
      <Button type="submit" name="intent" value="decline" size="lg" variant="outline" disabled={pending}>
        {decline}
      </Button>
      <Button type="submit" name="intent" value="cancel" size="lg" variant="ghost" disabled={pending}>
        {cancel}
      </Button>
    </div>
  );
}
