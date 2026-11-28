import { createFormatter } from "next-intl";
import { describe, expect, it } from "vitest";
import {
  formatCalendarDay,
  formatChartDay,
  formatCount,
  formatDate,
  formatDateTime,
  formatDecimal,
  formatDeliveryDate,
  formatSlotRange,
  formatSlotTime,
  formatTime,
  formatYear,
  INTL_FORMATS,
} from "@/lib/locale-format";
import { formatStorePrice } from "@/lib/money";
import type { AppLocale } from "@/i18n/routing";

// specs/019-admin-customers-formatting FR-014–FR-018, research R7, R8, R10 (check 2).
// `ar-u-nu-arab` asks for Arabic-Indic digits, so any value not pinned to Western digits shows up
// here even on a runtime whose `ar` default is already Western.

const ARABIC_INDIC = /[٠-٩۰-۹]/;
const ARABIC_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const LEVANTINE_MONTHS = /كانون|شباط|آذار|نيسان|أيار|حزيران|تموز|آب|أيلول|تشرين/;

function formatter(locale: string, timeZone = "UTC") {
  // A BCP 47 tag with a `-u-nu-` extension is not an app locale, but Intl accepts it.
  return createFormatter({ locale: locale as AppLocale, timeZone, formats: INTL_FORMATS });
}

const ar = formatter("ar-u-nu-arab");
const en = formatter("en");
/** 14:05 UTC on 2026-11-23. */
const MOMENT = new Date(Date.UTC(2026, 10, 23, 14, 5));

describe("Western digits in Arabic", () => {
  it.each([
    ["formatCount", () => formatCount(ar, 1234567)],
    ["formatDecimal", () => formatDecimal(ar, 4.5, 1)],
    ["formatDeliveryDate", () => formatDeliveryDate(ar, "2026-11-23")],
    ["formatCalendarDay", () => formatCalendarDay(ar, "2026-11-23")],
    ["formatChartDay", () => formatChartDay(ar, "2026-11-23")],
    ["formatDate", () => formatDate(ar, MOMENT, "Asia/Riyadh")],
    ["formatDateTime", () => formatDateTime(ar, MOMENT, "Asia/Riyadh")],
    ["formatTime", () => formatTime(ar, MOMENT, "Asia/Riyadh")],
    ["formatSlotTime", () => formatSlotTime(ar, 990)],
    ["formatYear", () => formatYear(ar, MOMENT, "Asia/Riyadh")],
    ["formatStorePrice", () => formatStorePrice(ar, 123456, "USD")],
  ])("%s uses 0–9", (_name, run) => {
    const text = run();
    expect(text).not.toMatch(ARABIC_INDIC);
    expect(text).toMatch(/[0-9]/);
  });
});

describe("Arabic month names", () => {
  const months = Array.from({ length: 12 }, (_, index) => index);

  it("formatDate shows يناير … ديسمبر in order, never numeric or Levantine", () => {
    const names = months.map((month) => formatDate(ar, new Date(Date.UTC(2026, month, 15, 12)), "UTC"));
    names.forEach((text, index) => {
      expect(text).toContain(ARABIC_MONTHS[index]);
      expect(text).not.toMatch(LEVANTINE_MONTHS);
      expect(text).not.toContain("/");
    });
  });

  it("formatCalendarDay shows يناير … ديسمبر in order, never numeric or Levantine", () => {
    months.forEach((month) => {
      const text = formatCalendarDay(ar, `2026-${String(month + 1).padStart(2, "0")}-15`);
      expect(text).toContain(ARABIC_MONTHS[month]);
      expect(text).not.toMatch(LEVANTINE_MONTHS);
      expect(text).not.toContain("/");
    });
  });

  it("formatDateTime and formatDeliveryDate name the month", () => {
    expect(formatDateTime(ar, MOMENT, "UTC")).toContain("نوفمبر");
    expect(formatDeliveryDate(ar, "2026-11-23")).toContain("نوفمبر");
  });
});

describe("each date kind", () => {
  it("formats in English", () => {
    expect(formatDeliveryDate(en, "2026-11-23")).toBe("Monday, November 23, 2026");
    expect(formatCalendarDay(en, "2026-11-23")).toBe("Nov 23, 2026");
    expect(formatDate(en, MOMENT, "UTC")).toBe("Nov 23, 2026");
    expect(formatDateTime(en, MOMENT, "UTC")).toBe("Nov 23, 2026, 2:05 PM");
    expect(formatTime(en, MOMENT, "UTC")).toBe("2:05 PM");
    expect(formatYear(en, MOMENT, "UTC")).toBe("2026");
    expect(formatChartDay(en, "2026-11-23")).toBe("Nov 23");
  });

  it("formats in Arabic", () => {
    const delivery = formatDeliveryDate(ar, "2026-11-23");
    expect(delivery).toContain("الاثنين");
    expect(delivery).toContain("23");
    expect(delivery).toContain("2026");
    expect(formatDate(ar, MOMENT, "UTC")).toMatch(/23 نوفمبر 2026/);
    expect(formatTime(ar, MOMENT, "UTC")).toContain("م");
    // specs/022-admin-dashboard research R14: day and month only, for chart labels.
    const chartDay = formatChartDay(ar, "2026-11-23");
    expect(chartDay).toContain("نوفمبر");
    expect(chartDay).toContain("23");
    expect(chartDay).not.toContain("2026");
  });

  it("uses the store time zone for moments", () => {
    // 23:30 UTC on Nov 23 is already Nov 24 in Riyadh.
    const late = new Date(Date.UTC(2026, 10, 23, 23, 30));
    expect(formatDate(en, late, "Asia/Riyadh")).toBe("Nov 24, 2026");
    expect(formatTime(en, late, "Asia/Riyadh")).toBe("2:30 AM");
  });

  it.each(["America/Los_Angeles", "Asia/Tokyo", "Pacific/Kiritimati", "Pacific/Pago_Pago"])(
    "never shifts a calendar date in %s",
    (timeZone) => {
      expect(formatDeliveryDate(formatter("en", timeZone), "2026-11-23")).toBe("Monday, November 23, 2026");
      expect(formatCalendarDay(formatter("en", timeZone), "2026-01-01")).toBe("Jan 1, 2026");
      expect(formatDeliveryDate(formatter("ar-u-nu-arab", timeZone), "2026-11-23")).toContain("الاثنين");
      expect(formatChartDay(formatter("en", timeZone), "2026-11-23")).toBe("Nov 23");
    },
  );
});

describe("numbers", () => {
  it("formats counts, decimals and slot times", () => {
    expect(formatCount(en, 1234)).toBe("1,234");
    expect(formatDecimal(en, 4.5, 1)).toBe("4.5");
    expect(formatDecimal(en, 4, 1)).toBe("4.0");
    expect(formatSlotTime(en, 990)).toBe("4:30 PM");
    expect(formatSlotRange(en, 540, 720)).toEqual({ start: "9:00 AM", end: "12:00 PM" });
  });

  it("formats prices with Western digits in Arabic", () => {
    const text = formatStorePrice(ar, 123456, "USD");
    expect(text).toContain("1,234.56");
  });

  it("uses the English currency symbol in both languages", () => {
    expect(formatStorePrice(en, 900, "USD")).toBe("$9.00");
    const arabic = formatStorePrice(ar, 900, "USD");
    expect(arabic).toContain("9.00");
    expect(arabic).toContain("$");
    expect(arabic).not.toContain("US");
    // The sign right before the number, as in English.
    expect(arabic).toMatch(/\$9\.00$/);
    expect(formatStorePrice(ar, 900, "EUR")).toContain("€");
    expect(formatStorePrice(ar, 900, "AED")).toContain("AED");
  });
});
