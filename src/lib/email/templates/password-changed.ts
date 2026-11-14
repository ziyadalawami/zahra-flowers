import type { AppLocale } from "@/i18n/routing";
import { getEmailTranslator, renderEmail, type RenderedEmail } from "../render";

/**
 * Sent after a completed reset (FR-026, clarification Q4). `forgotPasswordUrl` is the
 * forgot-password page; this email never carries a reset token of its own.
 */
export function buildPasswordChangedEmail({
  locale,
  name,
  forgotPasswordUrl,
}: {
  locale: AppLocale;
  name: string;
  forgotPasswordUrl: string;
}): RenderedEmail {
  const t = getEmailTranslator(locale);
  return renderEmail({
    locale,
    name,
    subject: t("passwordChanged.subject"),
    intro: [t("passwordChanged.intro"), t("passwordChanged.notYou")],
    button: { label: t("passwordChanged.button"), url: forgotPasswordUrl },
    notes: [],
  });
}
