"use client";

import { TriangleAlertIcon } from "lucide-react";
import Form from "next/form";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";
import { SubmitButton } from "@/components/admin/submit-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import type { PeriodErrorKey } from "@/lib/admin/dashboard-period";

type CustomRangeFormProps = {
  /** The dates shown in the fields: the typed ones after a refusal, else the shown period. */
  from: string;
  to: string;
  /** The store's today: no later day can be chosen (FR-004). */
  today: string;
  error?: PeriodErrorKey;
};

/**
 * The custom range (specs/022-admin-dashboard FR-004, FR-005, research R8, contracts/ui.md
 * "DashboardPeriodPicker"). Next's `<Form>` with a string action is a plain GET without JavaScript
 * and a soft navigation with it, so the period always lands in the address; the Apply button shows
 * its pending state only when JavaScript is on. A refused range shows its message above the
 * fields, focused so it is read out.
 */
export function DashboardCustomRangeForm({ from, to, today, error }: CustomRangeFormProps) {
  const t = useTranslations("admin.dashboard");
  const alertRef = useRef<HTMLDivElement>(null);
  // Unique ids: the style guide shows two pickers on one page.
  const fromId = `${useId()}-from`;
  const toId = `${useId()}-to`;

  useEffect(() => {
    if (error) alertRef.current?.focus();
  }, [error]);

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <Alert
          ref={alertRef}
          tabIndex={-1}
          role="alert"
          variant="destructive"
          data-slot="dashboard-period-error"
          data-error={error}
          className="outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <TriangleAlertIcon aria-hidden="true" strokeWidth={1.25} />
          <AlertTitle>{t("errors.title")}</AlertTitle>
          <AlertDescription>
            {t(`errors.${error}`)} {t("errors.showingDefault")}
          </AlertDescription>
        </Alert>
      ) : null}
      {/* noValidate: the server's translated messages (FR-004) replace the browser's own; `max` still
          greys out future days in the date picker. */}
      <Form action="" noValidate data-slot="dashboard-custom-range" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <input type="hidden" name="range" value="custom" />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={fromId} className="text-sm font-medium text-foreground">
            {t("period.from")}
          </label>
          <Input
            id={fromId}
            type="date"
            name="from"
            max={today}
            defaultValue={from}
            aria-invalid={error ? true : undefined}
            className="sm:w-44"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={toId} className="text-sm font-medium text-foreground">
            {t("period.to")}
          </label>
          <Input
            id={toId}
            type="date"
            name="to"
            max={today}
            defaultValue={to}
            aria-invalid={error ? true : undefined}
            className="sm:w-44"
          />
        </div>
        <SubmitButton variant="outline" pendingLabel={t("period.applying")}>
          {t("period.apply")}
        </SubmitButton>
      </Form>
    </div>
  );
}
