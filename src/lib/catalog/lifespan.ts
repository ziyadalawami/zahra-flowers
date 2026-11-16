import type { LifespanUnitValue } from "./product-schema";

type UnitKey = "day" | "week" | "month" | "year";

const UNIT_KEYS = {
  DAY: "day",
  WEEK: "week",
  MONTH: "month",
  YEAR: "year",
} as const satisfies Record<LifespanUnitValue, UnitKey>;

export type LifespanMessage =
  | {
      /** Under the `flowerInfo` namespace. */
      key: `lifespan.single.${UnitKey}`;
      /** `count` picks the plural form; `n` is the number as shown (Western digits). */
      values: { count: number; n: string };
    }
  | {
      key: `lifespan.range.${UnitKey}`;
      /** `count` is the upper bound, which decides the plural form of the unit. */
      values: { count: number; min: string; max: string };
    };

/**
 * Which translation to use for "how long it lasts" (specs/004-product-catalog research R14,
 * FR-026): a single duration when both ends are equal, otherwise a range. The wording and
 * plural forms live in the message files, so Arabic reads naturally.
 */
export function lifespanMessage(min: number, max: number, unit: LifespanUnitValue): LifespanMessage {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || min > max) {
    throw new RangeError("lifespan must be whole numbers with 1 <= min <= max");
  }
  const unitKey = UNIT_KEYS[unit];
  if (min === max) {
    return { key: `lifespan.single.${unitKey}`, values: { count: min, n: String(min) } };
  }
  return {
    key: `lifespan.range.${unitKey}`,
    values: { count: max, min: String(min), max: String(max) },
  };
}
