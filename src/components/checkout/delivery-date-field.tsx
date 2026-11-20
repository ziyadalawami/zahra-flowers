"use client";

import { CalendarIcon } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { ar, enUS } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getDirection } from "@/i18n/locale-config";
import type { AppLocale } from "@/i18n/routing";
import { isoDateToUtcDate, isRealIsoDate, type IsoDate } from "@/lib/checkout/delivery-date";
import type { DayStatus } from "@/lib/checkout/delivery-slots";
import { FieldError, type FieldState } from "./field-parts";

/**
 * The allowed dates, from `deliveryWindow` and the slot bookings on the server (007 research R2,
 * 012 research R2, R8).
 */
export type DeliveryDateOptions = {
  /** First allowed date, `YYYY-MM-DD`. */
  min: string;
  /** Last allowed date, `YYYY-MM-DD`. */
  max: string;
  /** Each date in the window that has no slot to book: fully booked, or closed (FR-006). */
  unavailableDays: Partial<Record<IsoDate, Exclude<DayStatus, "available">>>;
  /** Today's last booking time per slot, or that same-day delivery has closed (FR-003b). */
  hint: string;
};

const subscribeNothing = () => () => {};

/** A calendar date as a local midnight `Date`, the form react-day-picker works with. */
function toLocalDate(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function fromLocalDate(date: Date): IsoDate {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` as IsoDate;
}

/**
 * The delivery date (specs/007-checkout FR-010–FR-012, FR-011a, research R3). The server renders a
 * native date input limited to the allowed window, so the form works without JavaScript. Once
 * hydrated, it becomes a button opening a calendar in a popover, with a hidden `deliveryDate`
 * field. The server checks the date again either way.
 */
export function DeliveryDateField({
  field,
  options,
  onChange,
}: {
  field: FieldState;
  options: DeliveryDateOptions;
  /** Tells the slot field which date to show availability for (012 research R8). */
  onChange?: (date: string) => void;
}) {
  const t = useTranslations("checkout.date");
  const locale = useLocale() as AppLocale;
  const format = useFormatter();
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const [value, setValue] = useState(field.defaultValue);
  const [open, setOpen] = useState(false);

  const hintId = `${field.id}-hint`;
  const describedBy = [hintId, field.error ? field.errorId : undefined].filter(Boolean).join(" ");
  const hint = options.hint;
  const chosen = isRealIsoDate(value) ? value : null;
  const dayStatus = (date: Date) => options.unavailableDays[fromLocalDate(date)];

  return (
    <div className="flex flex-col gap-2">
      {hydrated ? (
        <>
          <Label htmlFor={field.id}>{t("label")}</Label>
          <input type="hidden" name="deliveryDate" value={chosen ?? ""} />
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              {/* Styled like `Input`, not a Button: no tracked capitals for a value (constitution VII). */}
              <button
                id={field.id}
                type="button"
                data-slot="delivery-date-trigger"
                data-invalid={field.error ? true : undefined}
                aria-describedby={describedBy}
                className="inline-flex min-h-11 w-full items-center gap-3 rounded-sm border border-input bg-card px-4 py-2 text-start text-base transition-[border-color,box-shadow] duration-150 hover:border-primary/60 focus-visible:border-primary focus-visible:shadow-[0_0_0_4px_rgb(155_59_96/0.15)] aria-expanded:border-primary data-invalid:border-destructive sm:max-w-sm"
              >
                <CalendarIcon strokeWidth={1.25} className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span data-slot="delivery-date-value" className={chosen ? "text-foreground" : "text-muted-foreground"}>
                  {chosen
                    ? format.dateTime(isoDateToUtcDate(chosen), { dateStyle: "full", timeZone: "UTC", numberingSystem: "latn" })
                    : t("choose")}
                </span>
              </button>
            </PopoverTrigger>
            <PopoverContent aria-label={t("calendarLabel")}>
              <Calendar
                mode="single"
                required
                autoFocus
                locale={locale === "ar" ? ar : enUS}
                dir={getDirection(locale)}
                lang={locale}
                selected={chosen ? toLocalDate(chosen) : undefined}
                defaultMonth={toLocalDate(chosen ?? options.min)}
                startMonth={toLocalDate(options.min)}
                endMonth={toLocalDate(options.max)}
                disabled={[
                  { before: toLocalDate(options.min) },
                  { after: toLocalDate(options.max) },
                  (date: Date) => dayStatus(date) !== undefined,
                ]}
                modifiers={{ full: (date: Date) => dayStatus(date) === "full" }}
                modifiersClassNames={{ full: "[&>button]:decoration-destructive" }}
                onSelect={(date) => {
                  if (!date) return;
                  const iso = fromLocalDate(date);
                  setValue(iso);
                  onChange?.(iso);
                  setOpen(false);
                }}
                labels={{
                  grid: t("calendarLabel"),
                  previousMonth: t("previousMonth"),
                  nextMonth: t("nextMonth"),
                  dayButton: (date) => {
                    const label = format.dateTime(isoDateToUtcDate(fromLocalDate(date)), {
                      dateStyle: "full",
                      timeZone: "UTC",
                      numberingSystem: "latn",
                    });
                    return dayStatus(date) === "full" ? t("fullyBookedDay", { date: label }) : label;
                  },
                }}
              />
            </PopoverContent>
          </Popover>
        </>
      ) : (
        <>
          <Label htmlFor={field.id}>{t("label")}</Label>
          <Input
            id={field.id}
            type="date"
            name="deliveryDate"
            min={options.min}
            max={options.max}
            defaultValue={field.defaultValue}
            aria-invalid={field.error ? true : undefined}
            aria-describedby={describedBy}
            className="sm:max-w-xs"
          />
        </>
      )}
      <p id={hintId} data-slot="delivery-date-hint" className="text-sm text-muted-foreground">
        {hint}
      </p>
      <FieldError id={field.errorId} error={field.error} />
    </div>
  );
}
