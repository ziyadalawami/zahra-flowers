/**
 * Parses one end of the shop's price range as typed by a visitor (specs/005-shop-discovery
 * FR-022, FR-023, research R5): a whole, non-negative amount in major units, up to 7 digits,
 * written with Latin, Arabic-Indic (٠–٩) or Eastern Arabic-Indic (۰–۹) digits.
 *
 * - `null`: nothing was entered, so this end of the range is open.
 * - `{ value }`: a valid amount.
 * - `{ invalid: true }`: something was entered but it is not a whole amount; the filter ignores
 *   it and tells the visitor why.
 */
export type WholeAmountResult = { value: number } | { invalid: true } | null;

export const PRICE_INPUT_MAX_LENGTH = 7;

const ARABIC_INDIC_ZERO = 0x0660;
const EASTERN_ARABIC_INDIC_ZERO = 0x06f0;
const WHOLE_AMOUNT = new RegExp(`^\\d{1,${PRICE_INPUT_MAX_LENGTH}}$`);

/** Converts Arabic-Indic and Eastern Arabic-Indic digits to Latin ones; other characters stay. */
export function toLatinDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const zero = code >= EASTERN_ARABIC_INDIC_ZERO ? EASTERN_ARABIC_INDIC_ZERO : ARABIC_INDIC_ZERO;
    return String(code - zero);
  });
}

export function parseWholeAmount(raw: string | null | undefined): WholeAmountResult {
  if (raw === null || raw === undefined) {
    return null;
  }
  const text = toLatinDigits(raw.trim());
  if (text === "") {
    return null;
  }
  if (!WHOLE_AMOUNT.test(text)) {
    return { invalid: true };
  }
  return { value: Number.parseInt(text, 10) };
}
