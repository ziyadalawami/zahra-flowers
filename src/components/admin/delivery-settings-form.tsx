"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { saveDeliverySettingsAction } from "@/app/[locale]/admin/delivery/actions";
import { Input } from "@/components/ui/input";
import { INITIAL_ADMIN_ACTION_STATE, type AdminActionState } from "@/lib/admin/action-state";
import {
  SLOT_CAPACITY_MAX,
  SLOT_TIME_MAX,
  SLOT_TIME_STEP,
  slotFieldName,
  type DeliverySettingsErrorKey,
  type DeliverySettingsFormValues,
} from "@/lib/admin/delivery-settings-input";
import { slotParam, type DeliverySlotKeyValue } from "@/lib/checkout/delivery-slots";
import { formatSlotTime } from "@/lib/checkout/format";
import { AdminNotice } from "./admin-notice";
import { SubmitButton } from "./submit-button";

export type DeliverySettingsActionData = { values?: DeliverySettingsFormValues };
type State = AdminActionState<DeliverySettingsActionData>;

export type DeliverySettingsFormSlot = {
  key: DeliverySlotKeyValue;
  startMinute: number;
  endMinute: number;
  capacity: number;
  enabled: boolean;
};

const TIME_OPTIONS = Array.from({ length: SLOT_TIME_MAX / SLOT_TIME_STEP + 1 }, (_, index) => index * SLOT_TIME_STEP);
const SELECT_CLASS =
  "min-h-11 w-full rounded-sm border border-input bg-card px-3 py-2 text-base text-foreground tabular-nums focus-visible:border-primary focus-visible:outline-none aria-invalid:border-destructive";

/**
 * The delivery settings (specs/012-delivery-slots-fee FR-016–FR-020, contracts/ui-delivery.md
 * "DeliverySettingsForm"): one card per slot with its times (half-hour selects), its orders per
 * day and whether it is offered, then the fee. One versioned save for everything, so a form
 * opened before someone else's save is refused. Works without JavaScript; after an error the
 * typed values come back.
 */
export function DeliverySettingsForm({
  slots,
  fee,
  version,
}: {
  slots: DeliverySettingsFormSlot[];
  /** The fee as plain input text (`formatMinorForInput`). */
  fee: string;
  version: number;
}) {
  const t = useTranslations("admin.delivery");
  const tCommon = useTranslations("admin.common");
  const tErrors = useTranslations("admin.delivery.errors");
  const tSlots = useTranslations("delivery.slots");
  const locale = useLocale();
  const format = useFormatter();
  const [state, formAction] = useActionState<State, FormData>(saveDeliverySettingsAction, INITIAL_ADMIN_ACTION_STATE);
  const noticeRef = useRef<HTMLDivElement>(null);
  const typed = state.data?.values;
  const fieldErrors = (state.fieldErrors ?? {}) as Record<string, DeliverySettingsErrorKey>;

  useEffect(() => {
    if (state.status === "idle") return;
    const first = Object.keys(fieldErrors)[0];
    if (state.status === "invalid" && first) document.getElementById(inputId(first))?.focus();
    else noticeRef.current?.focus();
    // Run once per answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.nonce]);

  const notice =
    state.status === "success"
      ? { tone: "success" as const, text: t("saved") }
      : state.status === "stale"
        ? { tone: "error" as const, text: t("stale") }
        : state.status === "invalid"
          ? { tone: "error" as const, text: tCommon("fixErrors") }
          : state.status === "forbidden"
            ? { tone: "error" as const, text: tCommon("forbidden") }
            : state.status === "error"
              ? { tone: "error" as const, text: tCommon("genericError") }
              : null;

  function textValue(name: string, initial: string): string {
    const value = typed?.[name];
    return typeof value === "string" ? value : initial;
  }

  function errorProps(name: string) {
    const error = fieldErrors[name];
    return {
      id: inputId(name),
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${inputId(name)}-error` : undefined,
    } as const;
  }

  function errorText(name: string) {
    const error = fieldErrors[name];
    if (!error) return null;
    return (
      <p id={`${inputId(name)}-error`} className="text-sm font-medium text-destructive">
        {error === "capacityRange" ? t("errors.capacityRange", { max: SLOT_CAPACITY_MAX }) : tErrors(error)}
      </p>
    );
  }

  return (
    <form
      key={state.nonce ?? "initial"}
      action={formAction}
      noValidate
      data-slot="delivery-settings-form"
      className="flex flex-col gap-6"
    >
      <input type="hidden" name="locale" value={locale} />
      {/* The version the form was opened with: a save over a newer one is refused (FR-020). */}
      <input type="hidden" name="version" value={version} />
      {notice ? (
        <AdminNotice ref={noticeRef} tone={notice.tone}>
          {notice.text}
        </AdminNotice>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {slots.map((slot) => {
          const start = slotFieldName(slot.key, "start");
          const end = slotFieldName(slot.key, "end");
          const capacity = slotFieldName(slot.key, "capacity");
          const enabled = slotFieldName(slot.key, "enabled");
          const typedEnabled = typed?.[enabled];
          return (
            <fieldset
              key={slot.key}
              data-slot="delivery-slot-settings"
              data-key={slot.key}
              className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-6"
            >
              <legend className="sr-only">{tSlots(slotParam(slot.key))}</legend>
              <h2 aria-hidden="true" className="font-display text-2xl text-foreground">
                {tSlots(slotParam(slot.key))}
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {([
                  [start, "starts", slot.startMinute],
                  [end, "ends", slot.endMinute],
                ] as const).map(([name, label, initial]) => (
                  <div key={name} className="flex flex-col gap-2">
                    <label htmlFor={inputId(name)} className="text-sm font-medium text-foreground">
                      {t(label)}
                    </label>
                    <select name={name} defaultValue={textValue(name, String(initial))} className={SELECT_CLASS} {...errorProps(name)}>
                      {TIME_OPTIONS.map((minute) => (
                        <option key={minute} value={minute}>
                          {formatSlotTime(format, minute)}
                        </option>
                      ))}
                    </select>
                    {errorText(name)}
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor={inputId(capacity)} className="text-sm font-medium text-foreground">
                  {t("capacity")}
                </label>
                <Input
                  name={capacity}
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  defaultValue={textValue(capacity, String(slot.capacity))}
                  className="sm:max-w-32"
                  {...errorProps(capacity)}
                />
                {errorText(capacity)}
              </div>
              <label className="flex min-h-11 items-center gap-3 text-foreground">
                <input
                  type="checkbox"
                  name={enabled}
                  defaultChecked={typeof typedEnabled === "boolean" ? typedEnabled : slot.enabled}
                  className="size-5 shrink-0 accent-primary"
                />
                {t("offered")}
              </label>
            </fieldset>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 sm:p-6">
        <label htmlFor={inputId("fee")} className="text-sm font-medium text-foreground">
          {t("fee")}
        </label>
        <Input
          name="fee"
          type="text"
          inputMode="decimal"
          dir="ltr"
          defaultValue={textValue("fee", fee)}
          className="sm:max-w-40"
          {...errorProps("fee")}
          aria-describedby={[`${inputId("fee")}-hint`, fieldErrors.fee ? `${inputId("fee")}-error` : null].filter(Boolean).join(" ")}
        />
        <p id={`${inputId("fee")}-hint`} className="text-sm text-muted-foreground">
          {t("feeHint")}
        </p>
        {errorText("fee")}
      </div>

      <div>
        <SubmitButton pendingLabel={tCommon("saving")}>{t("save")}</SubmitButton>
      </div>
    </form>
  );
}

function inputId(name: string): string {
  return `delivery-${name.replaceAll(".", "-")}`;
}
