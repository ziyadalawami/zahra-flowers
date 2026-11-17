"use client";

import { CalendarIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { useState } from "react";
import { ar, enUS } from "react-day-picker/locale";
import { GiftMessageField } from "@/components/checkout/gift-message-field";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getDirection } from "@/i18n/locale-config";
import type { AppLocale } from "@/i18n/routing";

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
