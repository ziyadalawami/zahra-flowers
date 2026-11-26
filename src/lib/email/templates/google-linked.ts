import { createFormatter } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { formatDateTime, INTL_FORMATS } from "@/lib/locale-format";
import { getEmailTranslator, renderAccountEmail, type RenderedEmail } from "../render";

/**
 * Sent once when Google is linked to an account that already existed (specs/021-google-login
 * FR-025, contracts/emails.md). The button goes to the forgot-password page; the email carries no
 * login or reset token of its own, and no Google account details. The time is shown in the store's
 * time zone in the shared `dateTime` style.
 */
export function buildGoogleLinkedEmail({
  locale,
  name,
  forgotPasswordUrl,
  linkedAt,
  timeZone,
}: {
  locale: AppLocale;
  name: string;
  forgotPasswordUrl: string;
  linkedAt: Date;
  timeZone: string;
}): RenderedEmail {
  const t = getEmailTranslator(locale);
  const time = formatDateTime(createFormatter({ locale, timeZone, formats: INTL_FORMATS }), linkedAt, timeZone);
  return renderAccountEmail({
    locale,
    name,
    subject: t("googleLinked.subject"),
    intro: [t("googleLinked.intro"), t("googleLinked.when", { time }), t("googleLinked.notYou")],
    button: { label: t("googleLinked.button"), url: forgotPasswordUrl },
    notes: [t("googleLinked.help")],
  });
}
