import "server-only";
import { getLocale } from "next-intl/server";
import { getOtherLocale } from "./locale-config";
import { routing, type AppLocale } from "./routing";

/**
 * The other language of the current request, for twin words (`TwinWord`, brand round
 * 2026-11-27). Components read the twin from that locale's messages with
 * `getTranslations({ locale, namespace })`.
 */
export async function getTwinLocale(): Promise<AppLocale> {
  const locale = await getLocale();
  const current = routing.locales.find((candidate) => candidate === locale) ?? routing.defaultLocale;
  return getOtherLocale(current);
}
