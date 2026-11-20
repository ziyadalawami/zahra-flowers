import { describe, expect, it } from "vitest";
import {
  DELIVERY_SLOT_KEYS,
  SAME_DAY_LEAD_MINUTES,
  availabilityMap,
  bookingKey,
  dayStatus,
  parseSlotParam,
  slotLastOrderMinute,
  slotParam,
  slotStatus,
  type SlotConfig,
} from "@/lib/checkout/delivery-slots";

// specs/012-delivery-slots-fee research R2, R3; data-model.md §6.

const AFTERNOON: SlotConfig = { key: "AFTERNOON", startMinute: 720, endMinute: 960, capacity: 3, enabled: true };
const SLOTS: SlotConfig[] = [
  { key: "MORNING", startMinute: 540, endMinute: 720, capacity: 10, enabled: true },
  AFTERNOON,
  { key: "EVENING", startMinute: 960, endMinute: 1200, capacity: 10, enabled: true },
];
const TODAY = "2026-11-20";
const TOMORROW = "2026-11-21";

describe("constants and slot params", () => {
  it("books today's slots until 2 hours before they start", () => {
    expect(SAME_DAY_LEAD_MINUTES).toBe(120);
  });

  it("lists the three slots in order", () => {
    expect(DELIVERY_SLOT_KEYS).toEqual(["MORNING", "AFTERNOON", "EVENING"]);
  });

  it("maps keys to lowercase params and back", () => {
    for (const key of DELIVERY_SLOT_KEYS) {
      expect(parseSlotParam(slotParam(key))).toBe(key);
    }
    expect(slotParam("AFTERNOON")).toBe("afternoon");
  });

  it.each(["", "night", "MORNING", " morning", null, undefined, 3])("rejects %j as a slot param", (value) => {
    expect(parseSlotParam(value)).toBeNull();
  });
});

describe("slotStatus", () => {
  const base = { date: TOMORROW, slot: AFTERNOON, now: { date: TODAY, minute: 0 }, booked: 0 };

  it("is available with room on a later day", () => {
    expect(slotStatus(base)).toBe("available");
  });

  it("is off when switched off, whatever else applies", () => {
    const slot = { ...AFTERNOON, enabled: false };
    expect(slotStatus({ ...base, slot })).toBe("off");
    expect(slotStatus({ ...base, slot, booked: 5 })).toBe("off");
    expect(slotStatus({ ...base, slot, date: TODAY, now: { date: TODAY, minute: 1000 } })).toBe("off");
  });

  it("applies the 2-hour rule on today only", () => {
    expect(slotStatus({ ...base, date: TODAY, now: { date: TODAY, minute: 600 } })).toBe("available");
    expect(slotStatus({ ...base, date: TODAY, now: { date: TODAY, minute: 601 } })).toBe("tooLate");
    expect(slotStatus({ ...base, date: TODAY, now: { date: TODAY, minute: 1439 } })).toBe("tooLate");
    expect(slotStatus({ ...base, date: TOMORROW, now: { date: TODAY, minute: 1439 } })).toBe("available");
  });

  it("treats a past date as too late", () => {
    expect(slotStatus({ ...base, date: "2026-11-19" })).toBe("tooLate");
  });

  it("puts too late before full", () => {
    expect(slotStatus({ ...base, date: TODAY, now: { date: TODAY, minute: 700 }, booked: 3 })).toBe("tooLate");
  });

  it("is full when bookings reach the capacity", () => {
    expect(slotStatus({ ...base, booked: 2 })).toBe("available");
    expect(slotStatus({ ...base, booked: 3 })).toBe("full");
    expect(slotStatus({ ...base, booked: 7 })).toBe("full");
  });

  it("is full at capacity 0", () => {
    expect(slotStatus({ ...base, slot: { ...AFTERNOON, capacity: 0 } })).toBe("full");
  });
});

describe("slotLastOrderMinute", () => {
  it("is the start minus the lead time, and can be negative", () => {
    expect(slotLastOrderMinute(AFTERNOON)).toBe(600);
    expect(slotLastOrderMinute({ ...AFTERNOON, startMinute: 60 })).toBe(-60);
  });
});

describe("dayStatus", () => {
  it("is available when any slot is", () => {
    expect(dayStatus(["full", "available", "off"])).toBe("available");
  });

  it("is full when none is available and one is full", () => {
    expect(dayStatus(["full", "off", "tooLate"])).toBe("full");
    expect(dayStatus(["full", "full", "full"])).toBe("full");
  });

  it("is closed otherwise", () => {
    expect(dayStatus(["off", "off", "off"])).toBe("closed");
    expect(dayStatus(["tooLate", "off", "tooLate"])).toBe("closed");
    expect(dayStatus([])).toBe("closed");
  });
});

describe("availabilityMap", () => {
  it("gives one status per date and slot, using the counts", () => {
    const counts = new Map([[bookingKey(TOMORROW, "AFTERNOON"), 3]]);
    const map = availabilityMap({ dates: [TODAY, TOMORROW], slots: SLOTS, counts, now: { date: TODAY, minute: 500 } });
    expect(map[TODAY]).toEqual({ MORNING: "tooLate", AFTERNOON: "available", EVENING: "available" });
    expect(map[TOMORROW]).toEqual({ MORNING: "available", AFTERNOON: "full", EVENING: "available" });
  });

  it("treats a missing count as no bookings", () => {
    const map = availabilityMap({ dates: [TOMORROW], slots: SLOTS, counts: new Map(), now: { date: TODAY, minute: 0 } });
    expect(Object.values(map[TOMORROW])).toEqual(["available", "available", "available"]);
  });
});
