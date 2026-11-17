import { describe, expect, it } from "vitest";
import {
  MAX_DELIVERY_DAYS_AHEAD,
  SAME_DAY_CUTOFF_HOUR,
  addDays,
  deliveryWindow,
  isDeliveryDateAllowed,
  isRealIsoDate,
  storeDateTime,
} from "@/lib/checkout/delivery-date";

// Asia/Riyadh is UTC+3 all year, so store times are easy to build from UTC instants.
const RIYADH = "Asia/Riyadh";
const NEW_YORK = "America/New_York";

/** A UTC instant for a wall-clock time in Riyadh (UTC+3). */
function riyadh(date: string, time: string): Date {
  const instant = new Date(`${date}T${time}:00Z`);
  return new Date(instant.getTime() - 3 * 60 * 60 * 1000);
}

describe("constants", () => {
  it("uses a 2 pm cut-off and a 60-day window", () => {
    expect(SAME_DAY_CUTOFF_HOUR).toBe(14);
    expect(MAX_DELIVERY_DAYS_AHEAD).toBe(60);
  });
});

describe("storeDateTime", () => {
  it("reads the store's date and hour, not UTC's", () => {
    // 22:30 UTC on Nov 16 is 01:30 on Nov 17 in Riyadh.
    expect(storeDateTime(new Date("2026-11-16T22:30:00Z"), RIYADH)).toEqual({ date: "2026-11-17", hour: 1 });
  });

  it("reports midnight as hour 0", () => {
    expect(storeDateTime(riyadh("2026-11-17", "00:00"), RIYADH)).toEqual({ date: "2026-11-17", hour: 0 });
  });
});

describe("addDays", () => {
  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("handles leap years", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });
});

describe("isRealIsoDate", () => {
  it("accepts real calendar dates", () => {
    expect(isRealIsoDate("2026-11-16")).toBe(true);
    expect(isRealIsoDate("2028-02-29")).toBe(true);
  });

  it.each(["2026-02-30", "2027-02-29", "2026-13-01", "2026-1-5", "2026/11/16", "", "tomorrow", "2026-11-16T00:00"])(
    "rejects %j",
    (value) => {
      expect(isRealIsoDate(value)).toBe(false);
    },
  );
});

describe("deliveryWindow", () => {
  it("allows today before the cut-off", () => {
    const window = deliveryWindow(riyadh("2026-11-16", "13:59"), RIYADH);
    expect(window).toEqual({
      today: "2026-11-16",
      earliest: "2026-11-16",
      latest: "2027-01-15",
      sameDayOpen: true,
    });
  });

  it("starts tomorrow from the cut-off on", () => {
    for (const time of ["14:00", "18:30", "23:59"]) {
      const window = deliveryWindow(riyadh("2026-11-16", time), RIYADH);
      expect(window.today).toBe("2026-11-16");
      expect(window.earliest).toBe("2026-11-17");
      expect(window.sameDayOpen).toBe(false);
    }
  });

  it("opens the new day at midnight", () => {
    const window = deliveryWindow(riyadh("2026-11-17", "00:00"), RIYADH);
    expect(window.today).toBe("2026-11-17");
    expect(window.earliest).toBe("2026-11-17");
    expect(window.sameDayOpen).toBe(true);
  });

  it("uses the store's date when UTC is still on the previous day", () => {
    // 21:30 UTC on Dec 31 is 00:30 on Jan 1 in Riyadh.
    const window = deliveryWindow(new Date("2026-12-31T21:30:00Z"), RIYADH);
    expect(window.today).toBe("2027-01-01");
    expect(window.earliest).toBe("2027-01-01");
  });

  it("counts 60 days ahead inclusively, across a leap day", () => {
    const window = deliveryWindow(riyadh("2028-01-15", "09:00"), RIYADH);
    expect(window.latest).toBe(addDays("2028-01-15", 60));
    expect(window.latest).toBe("2028-03-15");
  });

  it("never skips or repeats a day across daylight-saving changes", () => {
    for (const [from, to] of [
      ["2027-03-13T00:00:00Z", "2027-03-16T00:00:00Z"],
      ["2027-11-06T00:00:00Z", "2027-11-09T00:00:00Z"],
    ]) {
      const days: string[] = [];
      for (let t = Date.parse(from); t <= Date.parse(to); t += 15 * 60 * 1000) {
        const { today } = deliveryWindow(new Date(t), NEW_YORK);
        if (days.at(-1) !== today) days.push(today);
      }
      for (let i = 1; i < days.length; i += 1) {
        expect(days[i]).toBe(addDays(days[i - 1], 1));
      }
    }
  });
});

describe("isDeliveryDateAllowed", () => {
  const window = deliveryWindow(riyadh("2026-11-16", "15:00"), RIYADH);

  it("accepts the first and last allowed days", () => {
    expect(isDeliveryDateAllowed(window.earliest, window)).toBe(true);
    expect(isDeliveryDateAllowed(window.latest, window)).toBe(true);
    expect(isDeliveryDateAllowed("2026-12-01", window)).toBe(true);
  });

  it("rejects days outside the window", () => {
    expect(isDeliveryDateAllowed("2026-11-15", window)).toBe(false);
    expect(isDeliveryDateAllowed("2026-11-16", window)).toBe(false);
    expect(isDeliveryDateAllowed(addDays(window.latest, 1), window)).toBe(false);
  });

  it("rejects values that are not real dates", () => {
    expect(isDeliveryDateAllowed("2026-02-30", window)).toBe(false);
    expect(isDeliveryDateAllowed("2026-1-5", window)).toBe(false);
    expect(isDeliveryDateAllowed("", window)).toBe(false);
  });
});
