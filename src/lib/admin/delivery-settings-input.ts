import { toLatinDigits } from "@/lib/catalog/price-input";
import { DELIVERY_SLOT_KEYS, type DeliverySlotKeyValue } from "@/lib/checkout/delivery-slots";
import { majorToMinor, minorUnitDigits, parseMoneyInput } from "@/lib/money";

/**
 * The admin delivery settings form (specs/012-delivery-slots-fee FR-016–FR-020, research R9,
 * contracts/routes-and-actions.md "saveDeliverySettingsAction"). Pure: reads the posted fields,
 * keeps the typed text for re-display, and validates everything at once so every error shows.
 *
 * Field names: `version`, `fee`, and `slots.{KEY}.start|end|capacity|enabled` for each key.
 */

/** Slot times are half hours from 00:00 to 23:30, in minutes after midnight (store time). */
export const SLOT_TIME_STEP = 30;
export const SLOT_TIME_MAX = 24 * 60 - SLOT_TIME_STEP;
export const SLOT_CAPACITY_MAX = 999;
/** Highest delivery fee, in major units of the store currency. */
export const DELIVERY_FEE_MAX_MAJOR = 1000;

export type DeliverySettingsErrorKey =
  | "timeFormat"
  | "timeOrder"
  | "overlap"
  | "capacityRange"
  | "capacityFormat"
  | "feeFormat"
  | "feeTooManyDecimals"
  | "feeTooLarge"
  | "unexpected";

/** The form's text, as typed: echoed back after an error (FR-009 of 008). */
export type DeliverySettingsFormValues = Record<string, string | boolean>;

export type DeliverySettingsInput = {
  version: number;
  feeMinor: number;
  /** In display order. */
  slots: { key: DeliverySlotKeyValue; startMinute: number; endMinute: number; capacity: number; enabled: boolean }[];
};

export type DeliverySettingsParseResult =
  | { ok: true; data: DeliverySettingsInput }
  | { ok: false; fieldErrors: Record<string, DeliverySettingsErrorKey> };

export function slotFieldName(key: DeliverySlotKeyValue, part: "start" | "end" | "capacity" | "enabled"): string {
  return `slots.${key}.${part}`;
}

function text(formData: FormData, name: string): string | null {
  const value = formData.get(name);
  return typeof value === "string" ? value : null;
}

/** Every posted field the form has, as text (missing fields are left out). */
export function readDeliverySettingsForm(formData: FormData): DeliverySettingsFormValues {
  const values: DeliverySettingsFormValues = {};
  for (const name of ["version", "fee"]) {
    const value = text(formData, name);
    if (value !== null) values[name] = value;
  }
  for (const key of DELIVERY_SLOT_KEYS) {
    for (const part of ["start", "end", "capacity"] as const) {
      const value = text(formData, slotFieldName(key, part));
      if (value !== null) values[slotFieldName(key, part)] = value;
    }
    values[slotFieldName(key, "enabled")] = text(formData, slotFieldName(key, "enabled")) === "on";
  }
  return values;
}

function parseMinute(raw: string | boolean | undefined): number | null {
  if (typeof raw !== "string") return null;
  const value = toLatinDigits(raw.trim());
  if (!/^\d{1,4}$/.test(value)) return null;
  const minute = Number(value);
  return minute <= SLOT_TIME_MAX && minute % SLOT_TIME_STEP === 0 ? minute : null;
}

function parseCapacity(raw: string | boolean | undefined): number | DeliverySettingsErrorKey {
  if (typeof raw !== "string") return "capacityFormat";
  const value = toLatinDigits(raw.trim());
  if (/^-?\d+$/.test(value)) {
    const capacity = Number(value);
    return capacity >= 0 && capacity <= SLOT_CAPACITY_MAX ? capacity : "capacityRange";
  }
  return "capacityFormat";
}

function parseFee(raw: string | boolean | undefined, currency: string): number | DeliverySettingsErrorKey {
  if (typeof raw !== "string") return "feeFormat";
  const result = parseMoneyInput(raw, minorUnitDigits(currency));
  if ("error" in result) {
    // A fee of zero is "Free delivery" (FR-012); a price can't be zero, a fee can.
    if (result.error === "zero") return 0;
    if (result.error === "tooManyDecimals") return "feeTooManyDecimals";
    if (result.error === "tooLarge") return "feeTooLarge";
    return "feeFormat";
  }
  return result.minor > majorToMinor(DELIVERY_FEE_MAX_MAJOR, currency) ? "feeTooLarge" : result.minor;
}

/**
 * Validates the form (FR-016–FR-018): half-hour times in 00:00–23:30, each slot starting before
 * it ends and ending no later than the next one starts, capacity a whole number 0–999 (Arabic
 * digits accepted) and a fee from 0 to 1,000.00 in the store currency. The first error per field
 * wins; a missing slot field or version is `unexpected` (a forged or broken form).
 */
export function parseDeliverySettings(values: DeliverySettingsFormValues, currency: string): DeliverySettingsParseResult {
  const errors: Record<string, DeliverySettingsErrorKey> = {};
  const set = (field: string, key: DeliverySettingsErrorKey) => {
    errors[field] ??= key;
  };

  const versionText = values.version;
  const version = typeof versionText === "string" && /^\d{1,9}$/.test(versionText) ? Number(versionText) : 0;
  if (version < 1) set("form", "unexpected");

  const slots: DeliverySettingsInput["slots"] = [];
  for (const key of DELIVERY_SLOT_KEYS) {
    const startName = slotFieldName(key, "start");
    const endName = slotFieldName(key, "end");
    const capacityName = slotFieldName(key, "capacity");
    if (!(startName in values) || !(endName in values) || !(capacityName in values)) {
      set("form", "unexpected");
      continue;
    }
    const startMinute = parseMinute(values[startName]);
    const endMinute = parseMinute(values[endName]);
    if (startMinute === null) set(startName, "timeFormat");
    if (endMinute === null) set(endName, "timeFormat");
    if (startMinute !== null && endMinute !== null && startMinute >= endMinute) set(endName, "timeOrder");
    const capacity = parseCapacity(values[capacityName]);
    if (typeof capacity === "string") set(capacityName, capacity);
    slots.push({
      key,
      startMinute: startMinute ?? 0,
      endMinute: endMinute ?? 0,
      capacity: typeof capacity === "number" ? capacity : 0,
      enabled: values[slotFieldName(key, "enabled")] === true,
    });
  }

  // Slots keep their order and never overlap: each ends no later than the next one starts.
  for (let index = 1; index < slots.length; index += 1) {
    const previous = slots[index - 1];
    const current = slots[index];
    const startName = slotFieldName(current.key, "start");
    const bothValid =
      !errors[slotFieldName(previous.key, "end")] && !errors[slotFieldName(previous.key, "start")] && !errors[startName];
    if (bothValid && previous.endMinute > current.startMinute) set(startName, "overlap");
  }

  const fee = parseFee(values.fee, currency);
  if (typeof fee === "string") set("fee", fee);

  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return { ok: true, data: { version, feeMinor: fee as number, slots } };
}
