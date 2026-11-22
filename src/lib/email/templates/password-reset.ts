import type { AppLocale } from "@/i18n/routing";
import { getEmailTranslator, renderAccountEmail, type RenderedEmail } from "../render";

/** Reset links last 1 hour (FR-024). */
export const RESET_LINK_HOURS = 1;

/** Sent on a forgot-password request for an existing account (contracts/emails.md). */
export function buildPasswordResetEmail({
  locale,
  name,
  url,
}: {
  locale: AppLocale;
  name: string;
  url: string;
}): RenderedEmail {
  const t = getEmailTranslator(locale);
  return renderAccountEmail({
    locale,
    name,
    subject: t("passwordReset.subject"),
    intro: [t("passwordReset.intro")],
    button: { label: t("passwordReset.button"), url },
    notes: [t("passwordReset.expiry", { hours: RESET_LINK_HOURS }), t("passwordReset.ignore")],
  });
}
