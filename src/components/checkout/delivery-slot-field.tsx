"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { IsoDate } from "@/lib/checkout/delivery-date";
import {
  slotParam,
  type AvailabilityMap,
  type DeliverySlotKeyValue,
  type SlotStatus,
} from "@/lib/checkout/delivery-slots";
import { formatSlotRange } from "@/lib/checkout/format";
import { cn } from "@/lib/utils";
import { FieldError, type FieldState } from "./field-parts";

/** A slot as the form shows it: key, times and whether it is offered at all. */
export type SlotOption = { key: DeliverySlotKeyValue; startMinute: number; endMinute: number; enabled: boolean };

const subscribeNothing = () => () => {};

/**
 * The delivery time (specs/012-delivery-slots-fee FR-005, FR-010, research R8,
 * contracts/ui-delivery.md "DeliverySlotField"): three native radios, so it works before
 * hydration and without JavaScript, each showing its name, its times and, when it can't be
 * booked, why. Statuses come from the availability map for the chosen date; after hydration they
 * follow the date picker at once, and a checked slot that becomes unavailable is unchecked and
 * announced. The server checks the date and slot again either way.
 */
export function DeliverySlotField({
  field,
  slots,
  availability,
  date,
}: {
  field: FieldState;
  slots: readonly SlotOption[];
  availability: AvailabilityMap;
  /** The chosen delivery date, or "" before one is chosen. */
  date: string;
}) {
  const t = useTranslations("checkout.slot");
  const tDelivery = useTranslations("delivery");
  const format = useFormatter();
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const fieldsetRef = useRef<HTMLFieldSetElement>(null);
  const [announcement, setAnnouncement] = useState("");

  function statusOf(slot: SlotOption): SlotStatus {
    const statuses = availability[date as IsoDate];
    if (statuses) return statuses[slot.key];
    return slot.enabled ? "available" : "off";
  }

  // A checked slot that the new date can't take is unchecked and announced (US1 scenario 6).
  const statusKey = slots.map((slot) => statusOf(slot)).join(",");
  useEffect(() => {
    const checked = fieldsetRef.current?.querySelector<HTMLInputElement>('input[name="deliverySlot"]:checked');
    if (checked?.disabled) {
      checked.checked = false;
      setAnnouncement(t("cleared"));
    }
  }, [statusKey, t]);

  const hintId = `${field.id}-hint`;
  const describedBy = [hydrated ? undefined : hintId, field.error ? field.errorId : undefined].filter(Boolean).join(" ");

  return (
    <fieldset
      ref={fieldsetRef}
      id={field.id}
      tabIndex={-1}
      aria-describedby={describedBy || undefined}
      aria-invalid={field.error ? true : undefined}
      data-slot="delivery-slot-field"
      className="flex flex-col gap-3 outline-none"
    >
      <legend className="mb-2 text-sm font-medium text-foreground">{t("legend")}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {slots.map((slot) => {
          const status = statusOf(slot);
          const reason = status === "available" ? null : status;
          const unavailable = reason !== null;
          const value = slotParam(slot.key);
          return (
            <label
              key={slot.key}
              data-slot="delivery-slot-option"
              data-status={status}
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-3 rounded-sm border border-input bg-card p-4 transition-colors duration-150",
                "has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:border-primary",
                unavailable ? "cursor-not-allowed bg-muted/60" : "hover:border-primary/60",
              )}
            >
              <input
                type="radio"
                name="deliverySlot"
                value={value}
                defaultChecked={field.defaultValue === value && !unavailable}
                disabled={unavailable}
                className="mt-1 size-4 shrink-0 accent-primary"
              />
              <span className="flex flex-col gap-0.5">
                <span className={cn("font-medium", unavailable ? "text-muted-foreground" : "text-foreground")}>
                  {tDelivery(`slots.${value}`)}
                </span>
                <span className="text-sm tabular-nums text-muted-foreground">
                  {tDelivery("timeRange", formatSlotRange(format, slot.startMinute, slot.endMinute))}
                </span>
                {reason ? (
                  <span data-slot="delivery-slot-reason" className="text-sm font-medium text-muted-foreground">
                    {t(`reason.${reason}`)}
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
      {hydrated ? null : (
        <p id={hintId} className="text-sm text-muted-foreground">
          {t("checkedOnSend")}
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <FieldError id={field.errorId} error={field.error} />
    </fieldset>
  );
}
