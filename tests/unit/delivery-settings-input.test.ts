import { describe, expect, it } from "vitest";
import {
  parseDeliverySettings,
  readDeliverySettingsForm,
  slotFieldName,
  type DeliverySettingsFormValues,
} from "../../src/lib/admin/delivery-settings-input";

// specs/012-delivery-slots-fee T051: the admin delivery settings form (FR-016–FR-018, research R9).

function form(overrides: Record<string, string | null> = {}): FormData {
  const data = new FormData();
  const fields: Record<string, string | null> = {
    version: "3",
    fee: "5.00",
    "slots.MORNING.start": "540",
    "slots.MORNING.end": "720",
    "slots.MORNING.capacity": "10",
    "slots.MORNING.enabled": "on",
    "slots.AFTERNOON.start": "720",
    "slots.AFTERNOON.end": "960",
    "slots.AFTERNOON.capacity": "10",
    "slots.AFTERNOON.enabled": "on",
    "slots.EVENING.start": "960",
    "slots.EVENING.end": "1200",
    "slots.EVENING.capacity": "10",
    ...overrides,
  };
  for (const [name, value] of Object.entries(fields)) if (value !== null) data.set(name, value);
  return data;
}

function parse(overrides: Record<string, string | null> = {}) {
  return parseDeliverySettings(readDeliverySettingsForm(form(overrides)), "USD");
}

function errorsOf(overrides: Record<string, string | null>) {
  const result = parse(overrides);
  if (result.ok) throw new Error("expected errors");
  return result.fieldErrors;
}

describe("parseDeliverySettings", () => {
  it("accepts the defaults and reads every value", () => {
    const result = parse();
    expect(result).toEqual({
      ok: true,
      data: {
        version: 3,
        feeMinor: 500,
        slots: [
          { key: "MORNING", startMinute: 540, endMinute: 720, capacity: 10, enabled: true },
          { key: "AFTERNOON", startMinute: 720, endMinute: 960, capacity: 10, enabled: true },
          { key: "EVENING", startMinute: 960, endMinute: 1200, capacity: 10, enabled: false },
        ],
      },
    });
  });

  it("refuses times that aren't half hours from 00:00 to 23:30", () => {
    expect(errorsOf({ "slots.MORNING.start": "545" })[slotFieldName("MORNING", "start")]).toBe("timeFormat");
    expect(errorsOf({ "slots.EVENING.end": "1440" })[slotFieldName("EVENING", "end")]).toBe("timeFormat");
    expect(errorsOf({ "slots.EVENING.end": "-30" })[slotFieldName("EVENING", "end")]).toBe("timeFormat");
    expect(errorsOf({ "slots.EVENING.end": "abc" })[slotFieldName("EVENING", "end")]).toBe("timeFormat");
  });

  it("refuses a slot that doesn't start before it ends", () => {
    expect(errorsOf({ "slots.EVENING.start": "1200" })[slotFieldName("EVENING", "end")]).toBe("timeOrder");
  });

  it("refuses overlapping slots on the later slot's start", () => {
    expect(errorsOf({ "slots.MORNING.end": "750" })[slotFieldName("AFTERNOON", "start")]).toBe("overlap");
    // Touching is fine: Morning ends when Afternoon starts.
    expect(parse({ "slots.MORNING.end": "720" }).ok).toBe(true);
  });

  it("checks capacity as a whole number from 0 to 999, Arabic digits included", () => {
    const name = slotFieldName("MORNING", "capacity");
    expect(errorsOf({ [name]: "-1" })[name]).toBe("capacityRange");
    expect(errorsOf({ [name]: "1000" })[name]).toBe("capacityRange");
    expect(errorsOf({ [name]: "1.5" })[name]).toBe("capacityFormat");
    expect(errorsOf({ [name]: "abc" })[name]).toBe("capacityFormat");
    const arabic = parse({ [name]: "٤" });
    expect(arabic.ok && arabic.data.slots[0].capacity).toBe(4);
    const zero = parse({ [name]: "0" });
    expect(zero.ok && zero.data.slots[0].capacity).toBe(0);
  });

  it("allows a zero fee and checks its format and limit", () => {
    const free = parse({ fee: "0" });
    expect(free.ok && free.data.feeMinor).toBe(0);
    const arabic = parse({ fee: "٧٫٥" });
    expect(arabic.ok && arabic.data.feeMinor).toBe(750);
    expect(errorsOf({ fee: "2.555" }).fee).toBe("feeTooManyDecimals");
    expect(errorsOf({ fee: "1000.01" }).fee).toBe("feeTooLarge");
    expect(parse({ fee: "1000" }).ok).toBe(true);
    expect(errorsOf({ fee: "abc" }).fee).toBe("feeFormat");
    expect(errorsOf({ fee: "" }).fee).toBe("feeFormat");
  });

  it("treats a missing slot field or version as a broken form", () => {
    expect(errorsOf({ "slots.EVENING.capacity": null }).form).toBe("unexpected");
    expect(errorsOf({ version: null }).form).toBe("unexpected");
    expect(errorsOf({ version: "0" }).form).toBe("unexpected");
  });

  it("keeps the typed text for re-display", () => {
    const values: DeliverySettingsFormValues = readDeliverySettingsForm(form({ fee: "7.5x" }));
    expect(values.fee).toBe("7.5x");
    expect(values[slotFieldName("EVENING", "enabled")]).toBe(false);
    expect(values[slotFieldName("MORNING", "enabled")]).toBe(true);
  });
});
