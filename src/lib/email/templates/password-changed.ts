import { createFormatter } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { formatDateTime, INTL_FORMATS } from "@/lib/locale-format";
import { getEmailTranslator, renderAccountEmail, type RenderedEmail } from "../render";

/**
 * Sent after a completed reset (002 FR-026) and after a change on the account page
 * (specs/009-user-profile FR-023). `forgotPasswordUrl` is the forgot-password page; this email
 * never carries a reset token of its own. The time is shown in the store's time zone in the shared
 * `dateTime` style (specs/019-admin-customers-formatting research R8).
 */
export function buildPasswordChangedEmail({
  locale,
  name,
  forgotPasswordUrl,
  changedAt,
  timeZone,
}: {
  locale: AppLocale;
  name: string;
  forgotPasswordUrl: string;
  changedAt: Date;
  timeZone: string;
}): RenderedEmail {
  const t = getEmailTranslator(locale);
  const time = formatDateTime(createFormatter({ locale, timeZone, formats: INTL_FORMATS }), changedAt, timeZone);
  return renderAccountEmail({
    locale,
    name,
    subject: t("passwordChanged.subject"),
    intro: [t("passwordChanged.intro"), t("passwordChanged.when", { time }), t("passwordChanged.notYou")],
    button: { label: t("passwordChanged.button"), url: forgotPasswordUrl },
    notes: [],
  });
}
