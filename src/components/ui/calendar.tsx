"use client";

import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ChevronUpIcon } from "lucide-react";
import { DayPicker, type ChevronProps, type DayPickerProps, type Modifiers } from "react-day-picker";
import { cn } from "@/lib/utils";

export type CalendarLabels = {
  /** The grid's accessible name. */
  grid: string;
  previousMonth: string;
  nextMonth: string;
  /**
   * A day button's accessible name, for days that need more than the date (a fully booked day,
   * specs/012-delivery-slots-fee). Omitted: react-day-picker's formatted date.
   */
  dayButton?: (date: Date, modifiers: Modifiers) => string;
};

/** `Omit` for each member of a union (DayPicker's props differ by `mode`). */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

type CalendarProps = DistributiveOmit<DayPickerProps, "labels" | "classNames" | "components" | "numerals"> & {
  labels: CalendarLabels;
};

const CHEVRONS = { left: ChevronLeftIcon, right: ChevronRightIcon, up: ChevronUpIcon, down: ChevronDownIcon };

/**
 * react-day-picker chooses the chevron orientation from `dir` itself (left/right swap in RTL), so
 * the icon is drawn as given, without `rtl:-scale-x-100`.
 */
function CalendarChevron({ orientation = "left", className }: ChevronProps) {
  const Icon = CHEVRONS[orientation];
  return <Icon strokeWidth={1.25} className={cn("size-5", className)} aria-hidden="true" />;
}

/**
 * shadcn-style Calendar over react-day-picker 10.0.2 (specs/007-checkout research R3), styled
 * with theme tokens instead of the package stylesheet. It implements the WAI-ARIA date grid:
 * arrow, Page Up/Down and Home/End keys, and unavailable days announced as disabled. Western
 * digits in both languages; labels come in as props (literal text is a lint error).
 */
function Calendar({ labels, className, ...props }: CalendarProps) {
  return (
    <div data-slot="calendar">
      <DayPicker
        numerals="latn"
        labels={{
          labelGrid: () => labels.grid,
          labelPrevious: () => labels.previousMonth,
          labelNext: () => labels.nextMonth,
          ...(labels.dayButton ? { labelDayButton: labels.dayButton } : {}),
        }}
        className={cn("relative", className)}
        classNames={{
          root: "w-fit",
          months: "relative flex flex-col gap-4",
          month: "flex flex-col gap-3",
          nav: "absolute inset-x-0 top-0 flex items-center justify-between",
          button_previous:
            "inline-flex size-9 items-center justify-center rounded-sm text-foreground transition-colors duration-150 hover:bg-muted aria-disabled:pointer-events-none aria-disabled:opacity-40",
          button_next:
            "inline-flex size-9 items-center justify-center rounded-sm text-foreground transition-colors duration-150 hover:bg-muted aria-disabled:pointer-events-none aria-disabled:opacity-40",
          month_caption: "flex h-9 items-center justify-center",
          caption_label: "font-display text-lg text-foreground",
          month_grid: "border-collapse",
          weekdays: "flex",
          weekday: "w-10 pb-1 text-center text-xs font-medium text-muted-foreground",
          weeks: "",
          week: "flex",
          day: "group size-10 p-0 text-center",
          day_button:
            "inline-flex size-10 items-center justify-center rounded-sm text-sm tabular-nums text-foreground transition-colors duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none",
          selected: "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary",
          today: "[&>button]:font-semibold [&>button]:underline [&>button]:underline-offset-4",
          outside: "[&>button]:text-muted-foreground [&>button]:opacity-60",
          disabled: "[&>button]:text-muted-foreground [&>button]:opacity-40 [&>button]:line-through",
          hidden: "invisible",
          chevron: "",
        }}
        components={{ Chevron: CalendarChevron }}
        {...(props as DayPickerProps)}
      />
    </div>
  );
}

export { Calendar };
