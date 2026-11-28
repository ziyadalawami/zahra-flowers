import type { createFormatter } from "next-intl";

/**
 * Money helpers (constitution Principle VIII, specs/004-product-catalog research R4). Amounts
 * are stored and calculated as integers in the currency's smallest unit; these functions only
 * turn such an amount into the number a formatter needs for display.
 */

/** How many decimal places the currency uses: 2 for USD, 0 for JPY, 3 for KWD. */
export function minorUnitDigits(currency: string): number {
  const options = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions();
  return options.maximumFractionDigits ?? 2;
}

/**
 * Converts an integer amount in minor units (cents) to major units (dollars) for display only.
 * Never store or add the result: do arithmetic on the integer amounts.
 */
export function minorToMajor(amountMinor: number, currency: string): number {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError("amountMinor must be a non-negative integer");
  }
  return amountMinor / 10 ** minorUnitDigits(currency);
}

/** The one formatter method `formatStorePrice` needs; next-intl's `getFormatter()` and `createFormatter()` both provide it. */
export type NumberFormatterLike = Pick<ReturnType<typeof createFormatter>, "number">;

/**
 * The price text the site shows (specs/004-product-catalog FR-029, constitution VIII): the
 * currency formatted for the formatter's language, with Western digits in both languages. Used by
 * the `Price` component and by emails (specs/014-order-emails research R9), so both always agree.
 * Both languages use the English currency symbol.
 */
export function formatStorePrice(format: NumberFormatterLike, amountMinor: number, currency: string): string {
  const amount = minorToMajor(amountMinor, currency);
  const options = { style: "currency", currency, numberingSystem: "latn" } as const;
  const symbol = englishCurrencySymbol(currency);
  const withSymbol = format.number(amount, { ...options, currencyDisplay: "narrowSymbol" });
  // Arabic writes some symbols with Latin letters ("US$"), which an Arabic (RTL) line turns
  // into "$US". Both languages show the English symbol the English way (brand round
  // 2026-11-28): a sign goes right before the number ("$58.00", "-$5.00"), and a symbol made
  // of letters keeps the language's own place and its space ("58.00 AED").
  if (withSymbol.includes(symbol) && !/[A-Za-z]/.test(withSymbol.replace(symbol, ""))) {
    return withSymbol;
  }
  const code = format.number(amount, { ...options, currencyDisplay: "code" });
  if (/[A-Za-z]/.test(symbol)) return code.replace(currency, symbol);
  const number = code.replace(new RegExp(String.raw`\s*${currency}\s*`), "");
  return number.replace(/\d/, (digit) => `${symbol}${digit}`);
}

/** The currency's short English symbol: "$" for USD, "€" for EUR, "AED" where there is none. */
function englishCurrencySymbol(currency: string): string {
  const parts = new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0);
  return parts.find((part) => part.type === "currency")?.value ?? currency;
}

/**
 * Converts a whole amount in major units (e.g. dollars typed into the shop's price filter) to
 * minor units for comparing with `priceMinor` (specs/005-shop-discovery research R5). Integer
 * arithmetic only; the input must be a non-negative safe integer.
 */
export function majorToMinor(amountMajor: number, currency: string): number {
  if (!Number.isSafeInteger(amountMajor) || amountMajor < 0) {
    throw new RangeError("amountMajor must be a non-negative integer");
  }
  const result = amountMajor * 10 ** minorUnitDigits(currency);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError("amountMajor is too large");
  }
  return result;
}

/** The currency's fraction digits (2 for USD), for the admin price field (specs/008-admin-panel). */
export function currencyFractionDigits(currency: string): number {
  return minorUnitDigits(currency);
}

/** Highest price an admin can enter, in major units (specs/008-admin-panel spec Edge Cases). */
const MAX_PRICE_MAJOR_DIGITS = "100000";

export type MoneyInputError = "required" | "format" | "tooManyDecimals" | "zero" | "tooLarge";
export type MoneyInputResult = { minor: number } | { error: MoneyInputError };

const MONEY_PATTERN = /^(\d+)(?:[.٫](\d+))?$/;

/** Converts Arabic-Indic (٠–٩) and Eastern Arabic-Indic (۰–۹) digits to Latin ones. */
function latinDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
}

/**
 * Parses a price typed in the admin product form into minor units (specs/008-admin-panel
 * data-model.md "parseMoneyInput", research R9). String arithmetic only, so `45.10` is exactly
 * 4510: the major and fraction digits are joined as text, never multiplied as a float. Accepts
 * Latin, Arabic-Indic and Eastern Arabic-Indic digits and `.` or `٫`; no signs or grouping.
 */
export function parseMoneyInput(raw: string, fractionDigits: number): MoneyInputResult {
  const text = latinDigits(raw.trim());
  if (text === "") return { error: "required" };
  const match = MONEY_PATTERN.exec(text);
  if (!match) return { error: "format" };
  const whole = match[1].replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").replace(/0+$/, "");
  if (fraction.length > fractionDigits) return { error: "tooManyDecimals" };
  const digits = `${whole}${fraction.padEnd(fractionDigits, "0")}`.replace(/^0+(?=\d)/, "");
  if (/^0+$/.test(digits)) return { error: "zero" };
  const limit = `${MAX_PRICE_MAJOR_DIGITS}${"0".repeat(fractionDigits)}`;
  if (digits.length > limit.length || (digits.length === limit.length && digits > limit)) {
    return { error: "tooLarge" };
  }
  return { minor: Number.parseInt(digits, 10) };
}

/** Writes a stored amount back into the price field: plain Latin digits, no grouping. */
export function formatMinorForInput(minor: number, fractionDigits: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) throw new RangeError("minor must be a non-negative integer");
  if (fractionDigits === 0) return String(minor);
  const text = String(minor).padStart(fractionDigits + 1, "0");
  return `${text.slice(0, -fractionDigits)}.${text.slice(-fractionDigits)}`;
}
