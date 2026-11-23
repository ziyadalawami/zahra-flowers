import type messages from "../../messages/en.json";
import type { AppLocale } from "@/i18n/routing";
import type { INTL_FORMATS } from "@/lib/locale-format";

declare module "next-intl" {
  interface AppConfig {
    Locale: AppLocale;
    Messages: typeof messages;
    Formats: typeof INTL_FORMATS;
  }
}
