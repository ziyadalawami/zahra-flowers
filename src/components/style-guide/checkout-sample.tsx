"use client";

import { CalendarIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { useState } from "react";
import { ar, enUS } from "react-day-picker/locale";
import { DeliverySlotField, type SlotOption } from "@/components/checkout/delivery-slot-field";
import { GiftMessageField } from "@/components/checkout/gift-message-field";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getDirection } from "@/i18n/locale-config";
import type { AppLocale } from "@/i18n/routing";
import type { AvailabilityMap } from "@/lib/checkout/delivery-slots";

/** Sample slots for one fixed date: one open, one fully booked, one switched off (012 T027). */
const SAMPLE_DATE = "2026-12-24";
const SAMPLE_SLOTS: SlotOption[] = [
  { key: "MORNING", startMinute: 540, endMinute: 720, enabled: true },
  { key: "AFTERNOON", startMinute: 720, endMinute: 960, enabled: true },
  { key: "EVENING", startMinute: 960, endMinute: 1200, enabled: false },
];
const SAMPLE_AVAILABILITY: AvailabilityMap = {
  [SAMPLE_DATE]: { MORNING: "available", AFTERNOON: "full", EVENING: "off" },
};

type CheckoutSampleProps = {
  openCalendarLabel: string;
  calendarLabels: { grid: string; previousMonth: string; nextMonth: string };
  giftMessage: string;
};

/**
 * The checkout's client pieces on the style guide (specs/007-checkout T053): the Calendar in a
 * Popover, limited to the next 60 days, and the gift message field with its counter. Nothing here
 * submits a form.
 */
export function CheckoutSample({ openCalendarLabel, calendarLabels, giftMessage }: CheckoutSampleProps) {
  const locale = useLocale() as AppLocale;
  const [selected, setSelected] = useState<Date | undefined>(undefined);

  return (
    <div className="flex flex-col gap-8">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="self-start normal-case">
            <CalendarIcon strokeWidth={1.25} aria-hidden="true" />
            {openCalendarLabel}
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label={calendarLabels.grid}>
          <SampleCalendar locale={locale} selected={selected} onSelect={setSelected} labels={calendarLabels} />
        </PopoverContent>
      </Popover>
      <DeliverySlotField
        field={{ id: "style-guide-slot", errorId: "style-guide-slot-error", error: null, defaultValue: "morning" }}
        slots={SAMPLE_SLOTS}
        availability={SAMPLE_AVAILABILITY}
        date={SAMPLE_DATE}
      />
      <div className="max-w-xl">
        <GiftMessageField
          field={{ id: "style-guide-gift", errorId: "style-guide-gift-error", error: null, defaultValue: giftMessage }}
        />
      </div>
    </div>
  );
}

/** Rendered only while the popover is open, so "today" is read in the browser, never prerendered. */
function SampleCalendar({
  locale,
  selected,
  onSelect,
  labels,
}: {
  locale: AppLocale;
  selected: Date | undefined;
  onSelect: (date: Date | undefined) => void;
  labels: CheckoutSampleProps["calendarLabels"];
}) {
  const [today] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const last = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 60);
  return (
    <Calendar
      mode="single"
      autoFocus
      locale={locale === "ar" ? ar : enUS}
      dir={getDirection(locale)}
      lang={locale}
      selected={selected}
      onSelect={onSelect}
      startMonth={today}
      endMonth={last}
      disabled={[{ before: today }, { after: last }]}
      labels={labels}
    />
  );
}
