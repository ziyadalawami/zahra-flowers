import type { AppLocale } from "./routing";

export type TextDirection = "ltr" | "rtl";

export const LOCALE_DIRECTIONS = {
  en: "ltr",
  ar: "rtl",
} as const satisfies Record<AppLocale, TextDirection>;

export function getDirection(locale: AppLocale): TextDirection {
  return LOCALE_DIRECTIONS[locale];
}

export function getOtherLocale(locale: AppLocale): AppLocale {
  return locale === "en" ? "ar" : "en";
}

export { LOCALE_COOKIE_MAX_AGE_SECONDS, LOCALE_COOKIE_NAME } from "./locale-cookie";
