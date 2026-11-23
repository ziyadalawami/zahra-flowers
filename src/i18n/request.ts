import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { INTL_FORMATS } from "@/lib/locale-format";
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
    // One set of number and date formats for every page (specs/019-admin-customers-formatting
    // research R7); NextIntlClientProvider inherits them.
    formats: INTL_FORMATS,
  };
});
