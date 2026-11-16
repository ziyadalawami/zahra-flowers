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
