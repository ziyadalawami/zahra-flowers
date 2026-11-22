import type { AppLocale } from "@/i18n/routing";
import { getEmailTranslator, renderAccountEmail, type RenderedEmail } from "../render";

/** Verification links last 24 hours (FR-008). */
export const VERIFICATION_LINK_HOURS = 24;

/** Sent after sign-up and on a resend for an unverified account (contracts/emails.md). */
export function buildVerificationEmail({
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
    subject: t("verification.subject"),
    intro: [t("verification.intro")],
    button: { label: t("verification.button"), url },
    notes: [t("verification.expiry", { hours: VERIFICATION_LINK_HOURS }), t("verification.ignore")],
  });
}
