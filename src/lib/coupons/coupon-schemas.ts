import { z } from "zod";
import { toLatinDigits } from "@/lib/catalog/price-input";
import { isRealIsoDate, type IsoDate } from "@/lib/checkout/delivery-date";
import { parseMoneyInput, type MoneyInputError } from "@/lib/money";
import { COUPON_CODE_INPUT_MAX, normalizeCouponCode, type CouponKindValue } from "./coupon-rules";

/**
 * Input shapes for the coupon actions (specs/018-discount-coupons contracts/routes.md). The code
 * itself is checked by `normalizeCouponCode`, so a bad code is a field error, not a parse failure.
 */
export const applyCouponSchema = z.object({
  intent: z.enum(["apply", "remove"]),
  checkoutKey: z.uuid(),
  code: z.string().max(COUPON_CODE_INPUT_MAX * 4).optional(),
});

// --- Staff input (specs/018-discount-coupons contracts/routes.md "saveCouponAction", research R11) ---

export const COUPON_USAGE_LIMIT_MAX = 1_000_000;

export type CouponInputErrorKey =
  | "codeFormat"
  | "codeTaken"
  | "lockedWhenUsed"
  | "percentRange"
  | "amountRequired"
  | "amountFormat"
  | "amountDecimals"
  | "amountTooLarge"
  | "maxDiscountFormat"
  | "minOrderFormat"
  | "expiryFormat"
  | "expiryPast"
  | "usageLimitRange"
  | "perCustomerRange"
  | "perCustomerAboveTotal";

export type CouponInputField =
  | "code"
  | "kind"
  | "percent"
  | "amount"
  | "maxDiscount"
  | "minOrder"
  | "expiresOn"
  | "usageLimit"
  | "perCustomerLimit";

export const COUPON_INPUT_FIELDS: readonly CouponInputField[] = [
  "code",
  "kind",
  "percent",
  "amount",
  "maxDiscount",
  "minOrder",
  "expiresOn",
  "usageLimit",
  "perCustomerLimit",
];

export type CouponInput = {
  code: string;
  kind: CouponKindValue;
  percent: number | null;
  amountMinor: number | null;
  maxDiscountMinor: number | null;
  minOrderMinor: number | null;
  expiresOn: IsoDate;
  usageLimit: number;
  perCustomerLimit: number;
};

export type CouponInputResult =
  | { ok: true; data: CouponInput }
  | { ok: false; fieldErrors: Partial<Record<CouponInputField, CouponInputErrorKey>> };

/** Reads the typed values as strings, for parsing and for echoing back after an error. */
export function readCouponFormValues(formData: FormData): Record<CouponInputField, string> {
  const values = {} as Record<CouponInputField, string>;
  for (const field of COUPON_INPUT_FIELDS) {
    const value = formData.get(field);
    values[field] = typeof value === "string" ? value.slice(0, 256) : "";
  }
  return values;
}

function wholeNumber(raw: string): number | null {
  const text = toLatinDigits(raw.trim());
  return /^\d{1,9}$/.test(text) ? Number.parseInt(text, 10) : null;
}

const MONEY_ERRORS = {
  required: "amountRequired",
  zero: "amountRequired",
  format: "amountFormat",
  tooManyDecimals: "amountDecimals",
  tooLarge: "amountTooLarge",
} as const satisfies Record<MoneyInputError, CouponInputErrorKey>;

/**
 * Checks a coupon typed by staff. Pure: the caller passes the store's date, the currency's
 * decimals and, on edit, the stored expiry date (an unchanged past date may be kept). Only the
 * chosen kind's fields are read; the other kind's are ignored (contracts/ui-coupons.md).
 */
export function parseCouponInput(
  values: Record<CouponInputField, string>,
  { today, fractionDigits, storedExpiresOn = null }: { today: IsoDate; fractionDigits: number; storedExpiresOn?: IsoDate | null },
): CouponInputResult {
  const errors: Partial<Record<CouponInputField, CouponInputErrorKey>> = {};

  const code = normalizeCouponCode(values.code);
  if (!code) errors.code = "codeFormat";

  const kind: CouponKindValue = values.kind === "FIXED_AMOUNT" ? "FIXED_AMOUNT" : "PERCENTAGE";

  let percent: number | null = null;
  let amountMinor: number | null = null;
  let maxDiscountMinor: number | null = null;
  if (kind === "PERCENTAGE") {
    percent = wholeNumber(values.percent);
    if (percent === null || percent < 1 || percent > 100) errors.percent = "percentRange";
    if (values.maxDiscount.trim() !== "") {
      const max = parseMoneyInput(values.maxDiscount, fractionDigits);
      if ("minor" in max) maxDiscountMinor = max.minor;
      else errors.maxDiscount = "maxDiscountFormat";
    }
  } else {
    const amount = parseMoneyInput(values.amount, fractionDigits);
    if ("minor" in amount) amountMinor = amount.minor;
    else errors.amount = MONEY_ERRORS[amount.error];
  }

  let minOrderMinor: number | null = null;
  const minText = values.minOrder.trim();
  if (minText !== "") {
    const min = parseMoneyInput(minText, fractionDigits);
    if ("minor" in min) minOrderMinor = min.minor;
    else if (min.error !== "zero") errors.minOrder = "minOrderFormat";
  }

  const expiresOn = toLatinDigits(values.expiresOn.trim());
  if (!isRealIsoDate(expiresOn)) errors.expiresOn = "expiryFormat";
  else if (expiresOn < today && expiresOn !== storedExpiresOn) errors.expiresOn = "expiryPast";

  const usageLimit = wholeNumber(values.usageLimit);
  if (usageLimit === null || usageLimit < 1 || usageLimit > COUPON_USAGE_LIMIT_MAX) errors.usageLimit = "usageLimitRange";

  const perCustomerLimit = wholeNumber(values.perCustomerLimit);
  if (perCustomerLimit === null || perCustomerLimit < 1) errors.perCustomerLimit = "perCustomerRange";
  // Compared only with a valid total, so one mistake gives one error.
  else if (!errors.usageLimit && usageLimit !== null && perCustomerLimit > usageLimit) errors.perCustomerLimit = "perCustomerAboveTotal";

  if (Object.keys(errors).length > 0 || !code) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    data: {
      code,
      kind,
      percent,
      amountMinor,
      maxDiscountMinor,
      minOrderMinor,
      expiresOn,
      usageLimit: usageLimit as number,
      perCustomerLimit: perCustomerLimit as number,
    },
  };
}

// --- Admin list query ---

export const COUPON_LIST_STATUSES = ["active", "disabled", "expired", "usedUp"] as const;
export type CouponListStatus = (typeof COUPON_LIST_STATUSES)[number];
export const COUPONS_PER_PAGE = 25;

export type CouponListQuery = { status: CouponListStatus | null; q: string | null; page: number };

/** `?status=&q=&page=` with invalid values dropped (contracts/routes.md "Admin pages"). */
export function parseCouponListQuery(params: Record<string, string | string[] | undefined>): CouponListQuery {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const status = first(params.status);
  const q = toLatinDigits((first(params.q) ?? "").trim()).toUpperCase();
  const page = Number.parseInt(first(params.page) ?? "", 10);
  return {
    status: (COUPON_LIST_STATUSES as readonly string[]).includes(status ?? "") ? (status as CouponListStatus) : null,
    q: /^[A-Z0-9-]{1,32}$/.test(q) ? q : null,
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
  };
}
