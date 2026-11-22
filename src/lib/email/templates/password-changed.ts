import { createFormatter } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { getEmailTranslator, renderAccountEmail, type RenderedEmail } from "../render";

/**
 * Sent after a completed reset (002 FR-026) and after a change on the account page
 * (specs/009-user-profile FR-023). `forgotPasswordUrl` is the forgot-password page; this email
 * never carries a reset token of its own. The time is shown in the store's time zone, with its
 * name, so it reads the same wherever the customer is (research R10).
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
  const time = createFormatter({ locale, timeZone }).dateTime(changedAt, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  return renderAccountEmail({
    locale,
    name,
    subject: t("passwordChanged.subject"),
    intro: [t("passwordChanged.intro"), t("passwordChanged.when", { time }), t("passwordChanged.notYou")],
    button: { label: t("passwordChanged.button"), url: forgotPasswordUrl },
    notes: [],
  });
}
