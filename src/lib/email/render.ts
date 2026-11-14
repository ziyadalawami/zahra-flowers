import { createTranslator } from "next-intl";
import { getDirection } from "@/i18n/locale-config";
import type { AppLocale } from "@/i18n/routing";
import arMessages from "../../../messages/ar.json";
import enMessages from "../../../messages/en.json";

/**
 * Shared shell for every auth email (contracts/emails.md "Common structure"). Pure: no
 * environment access, so it is unit-tested directly. Links are passed in already built.
 */

const MESSAGES = { en: enMessages, ar: arMessages } as const;

export type EmailType = "verification" | "passwordReset" | "passwordChanged";

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
  links: string[];
};

export function getEmailTranslator(locale: AppLocale) {
  return createTranslator({ locale, messages: MESSAGES[locale], namespace: "emails" });
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

/** Absolute link to a page in the email's language (FR-033). `path` has no locale prefix. */
export function buildEmailLink(baseUrl: string, locale: AppLocale, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${locale}${path}`;
}

type EmailContent = {
  locale: AppLocale;
  subject: string;
  /** Paragraphs shown before the button. */
  intro: string[];
  button: { label: string; url: string };
  /** Paragraphs shown after the button (expiry, "didn't request this"). */
  notes: string[];
  /** The user's name, shown in the greeting. Escaped here. */
  name: string;
};

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Tahoma, Arial, 'Noto Sans Arabic', sans-serif";

export function renderEmail({ locale, subject, intro, button, notes, name }: EmailContent): RenderedEmail {
  const t = getEmailTranslator(locale);
  const dir = getDirection(locale);
  const storeName = t("common.storeName");
  const greeting = t("common.greeting", { name });
  const footer = t("common.footer", { storeName });
  const signOff = t("common.signOff");
  const linkFallback = t("common.linkFallback");

  const paragraph = (value: string) =>
    `<p style="margin: 0 0 16px; text-align: start;">${escapeHtml(value)}</p>`;

  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f7f4f2;">
<div dir="${dir}" style="max-width: 560px; margin: 0 auto; padding: 24px 16px; font-family: ${FONT_STACK}; font-size: 16px; line-height: 1.6; color: #1f1a17; text-align: start;">
<p style="margin: 0 0 24px; font-size: 20px; font-weight: 600; color: #9d174d; text-align: start;">${escapeHtml(storeName)}</p>
${paragraph(greeting)}
${intro.map(paragraph).join("\n")}
<p style="margin: 24px 0; text-align: start;"><a href="${escapeHtml(button.url)}" style="display: inline-block; padding: 12px 20px; border-radius: 6px; background-color: #9d174d; color: #ffffff; font-weight: 600; text-decoration: none;">${escapeHtml(button.label)}</a></p>
<p style="margin: 0 0 16px; font-size: 14px; color: #5c534e; text-align: start;">${escapeHtml(linkFallback)}<br><a href="${escapeHtml(button.url)}" dir="ltr" style="color: #9d174d; word-break: break-all;">${escapeHtml(button.url)}</a></p>
${notes.map(paragraph).join("\n")}
${paragraph(signOff)}
<hr style="border: 0; border-top: 1px solid #e5ddd8; margin: 24px 0;">
<p style="margin: 0; font-size: 13px; color: #5c534e; text-align: start;">${escapeHtml(footer)}</p>
</div>
</body>
</html>`;

  const text = [
    greeting,
    ...intro,
    `${button.label}: ${button.url}`,
    ...notes,
    signOff,
    "--",
    footer,
  ].join("\n\n");

  return { subject, html, text, links: [button.url] };
}
