/**
 * The fixed product colors, in display order (specs/005-shop-discovery FR-020, FR-021,
 * research R13). Keys are what the address and message keys use (`catalog.colors.{key}`); the
 * database stores the uppercase enum value (`ProductColor`). Swatch values are content colors,
 * not theme tokens, so they live here and nowhere else.
 *
 * No Prisma or `server-only` import: the filter UI, the seed and unit tests use this file.
 */
export const COLOR_KEYS = [
  "white",
  "pink",
  "red",
  "orange",
  "yellow",
  "purple",
  "blue",
  "green",
] as const;

export type ColorKey = (typeof COLOR_KEYS)[number];

/** The database enum value for a color key. */
export type ColorEnumValue = Uppercase<ColorKey>;

const COLOR_SWATCHES: Record<ColorKey, string> = {
  white: "#fbf8f1",
  pink: "#eba3b8",
  red: "#c2343f",
  orange: "#ec8a3c",
  yellow: "#f2cf4a",
  purple: "#8e5fb0",
  blue: "#5b84c4",
  green: "#5e8c4f",
};

/** Every color with its swatch, in display order. */
export const PRODUCT_COLORS: readonly { key: ColorKey; swatch: string }[] = COLOR_KEYS.map(
  (key) => ({ key, swatch: COLOR_SWATCHES[key] }),
);

export function colorSwatch(key: ColorKey): string {
  return COLOR_SWATCHES[key];
}

const COLOR_KEY_SET: ReadonlySet<string> = new Set(COLOR_KEYS);

export function isColorKey(value: string): value is ColorKey {
  return COLOR_KEY_SET.has(value);
}

export function toColorEnum(key: ColorKey): ColorEnumValue {
  return key.toUpperCase() as ColorEnumValue;
}

export function fromColorEnum(value: ColorEnumValue): ColorKey {
  return value.toLowerCase() as ColorKey;
}

/** Sorts and de-duplicates color keys into display order. */
export function orderColors(keys: Iterable<ColorKey>): ColorKey[] {
  const wanted = new Set(keys);
  return COLOR_KEYS.filter((key) => wanted.has(key));
}
