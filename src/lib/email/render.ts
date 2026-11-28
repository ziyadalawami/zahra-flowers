import { createTranslator } from "next-intl";
import { getDirection, getOtherLocale } from "@/i18n/locale-config";
import { EMAIL_COLORS, EMAIL_LOGO_SIZE, emailFonts, emailLogoUrl } from "./email-theme";
import type { AppLocale } from "@/i18n/routing";
import { INTL_FORMATS } from "@/lib/locale-format";
import arMessages from "../../../messages/ar.json";
import enMessages from "../../../messages/en.json";

/**
 * The shell every store email shares (specs/014-order-emails contracts/emails.md, which replaces
 * 002's "Common structure"). Pure: no environment access, so it is unit-tested directly. Links are
 * passed in already built.
 */

const MESSAGES = { en: enMessages, ar: arMessages } as const;

export type EmailType =
  | "verification"
  | "passwordReset"
  | "passwordChanged"
  | "googleLinked"
  | "orderConfirmation"
  | "orderStatus";

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
  links: string[];
};

export function getEmailTranslator(locale: AppLocale) {
  return createTranslator({ locale, messages: MESSAGES[locale], namespace: "emails", formats: INTL_FORMATS });
}

/**
 * A translator over every namespace, for emails that reuse the site's own wording (status names,
 * slot names, "Free delivery"), so an email reads exactly like the order page (014 FR-003).
 */
export function getSiteTranslator(locale: AppLocale) {
  return createTranslator({ locale, messages: MESSAGES[locale], formats: INTL_FORMATS });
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

type AccountEmailContent = {
  locale: AppLocale;
  subject: string;
  /** Paragraphs shown before the button. */
  intro: string[];
  button: { label: string; url: string };
  /** Paragraphs shown after the button (expiry, "didn't request this"). */
  notes: string[];
  /** The user's name, shown in the greeting. Escaped by the layout. */
  name: string;
};

/**
 * The account emails (verification, password reset, password changed) in the shared branded
 * layout (specs/014-order-emails US4, FR-019): the same wording, link and notes as before, with the
 * subject as the heading and the existing footer line as the reason. The site origin comes from the
 * action link itself, which is always absolute and built from `BETTER_AUTH_URL`.
 */
export function renderAccountEmail({ locale, subject, intro, button, notes, name }: AccountEmailContent): RenderedEmail {
  const t = getEmailTranslator(locale);
  return renderEmailLayout({
    locale,
    subject,
    preheader: intro[0] ?? subject,
    heading: subject,
    blocks: [
      { kind: "paragraph", text: t("common.greeting", { name: isolate(name) }) },
      ...intro.map((text) => ({ kind: "paragraph" as const, text })),
    ],
    button,
    afterButton: notes,
    reason: t("common.footer", { storeName: t("common.storeName") }),
    baseUrl: new URL(button.url).origin,
  });
}

/* ---------------------------------------------------------------------------------------------
 * The shared branded layout (specs/014-order-emails contracts/emails.md "Common layout",
 * research R4–R8). Pure: links and the base URL are passed in, so it is unit-tested directly.
 * ------------------------------------------------------------------------------------------- */

/** One value inside a block. `ltr` marks Western text (order numbers, phones) in Arabic emails. */
export type EmailValue = { text: string; ltr?: boolean };

export type EmailBlock =
  /** A paragraph, optionally ending with a link (the contact page in a store cancellation). */
  | { kind: "paragraph"; text: string; link?: { label: string; url: string } }
  | { kind: "details"; title?: string; rows: { label: string; value: string | EmailValue }[] }
  | { kind: "items"; title?: string; rows: { name: string; detail: string; amount: string }[] }
  | { kind: "totals"; rows: { label: string; value: string }[] }
  | { kind: "note"; title: string; text: string };

export type EmailLayoutContent = {
  locale: AppLocale;
  subject: string;
  /** The hidden preview line most inboxes show after the subject. */
  preheader: string;
  heading: string;
  blocks: EmailBlock[];
  button?: { label: string; url: string };
  /** Paragraphs after the button (expiry, "didn't request this"). */
  afterButton?: string[];
  /** The footer line saying why the customer got this email. */
  reason: string;
  /** The site origin (`BETTER_AUTH_URL`), for the logo and the footer links. */
  baseUrl: string;
};

const FSI = "⁨";
const PDI = "⁩";

/**
 * Isolates an interpolated value (a name, an order number) so its own direction never reorders the
 * sentence around it (research R8). Unicode isolates work in HTML, plain text and subjects alike.
 */
export function isolate(value: string): string {
  return `${FSI}${value}${PDI}`;
}

const C = EMAIL_COLORS;

/** Text that may wrap anywhere, for long names, addresses, URLs and gift messages. */
const WRAP = "overflow-wrap: anywhere; word-break: break-word;";

function valueHtml(value: string | EmailValue): string {
  const { text, ltr } = typeof value === "string" ? { text: value, ltr: false } : value;
  return ltr ? `<bdi dir="ltr">${escapeHtml(text)}</bdi>` : `<bdi>${escapeHtml(text)}</bdi>`;
}

function valueText(value: string | EmailValue): string {
  return typeof value === "string" ? value : value.text;
}

function blockText(block: EmailBlock): string {
  switch (block.kind) {
    case "paragraph":
      return block.link ? `${block.text} ${block.link.label}: ${block.link.url}` : block.text;
    case "details":
      return [...(block.title ? [block.title] : []), ...block.rows.map((row) => `${row.label}: ${valueText(row.value)}`)].join("\n");
    case "items":
      return [...(block.title ? [block.title] : []), ...block.rows.map((row) => `${row.name} (${row.detail}): ${row.amount}`)].join("\n");
    case "totals":
      return block.rows.map((row) => `${row.label}: ${row.value}`).join("\n");
    case "note":
      return `${block.title}\n${block.text}`;
  }
}

export function renderEmailLayout(content: EmailLayoutContent): RenderedEmail {
  const { locale, subject, preheader, heading, blocks, button, reason, baseUrl } = content;
  const afterButton = content.afterButton ?? [];
  const emails = getEmailTranslator(locale);
  const site = getSiteTranslator(locale);
  const twinLocale = getOtherLocale(locale);
  const twinWord = getSiteTranslator(twinLocale)("common.logoWord");
  const dir = getDirection(locale);
  const fonts = emailFonts(locale);
  const base = baseUrl.replace(/\/+$/, "");
  const homeUrl = `${base}/${locale}`;
  const contactUrl = `${base}/${locale}/contact`;
  const storeName = emails("common.storeName");
  const signOff = emails("common.signOff");
  const linkFallback = emails("common.linkFallback");
  const visitStore = emails("common.visitStore");
  const contactUs = emails("common.contactUs");
  const arabic = locale === "ar";

  // Letter-spacing never applies to Arabic (it would break letter joining).
  const tracking = (em: number) => (arabic ? "" : ` letter-spacing: ${em}em;`);
  // Every text cell sets its own background and text color, so forced dark modes invert them as a
  // pair and text stays readable (research R7).
  const cell = (background: string, color: string, extra = "") =>
    `background-color: ${background}; color: ${color}; font-family: ${fonts.body}; text-align: start;${extra ? ` ${extra}` : ""}`;
  const table = (margin: string) =>
    `<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; margin: ${margin};">`;
  const paragraph = (value: string, extra = "") =>
    `<p style="margin: 0 0 16px; text-align: start; ${WRAP}${extra}">${escapeHtml(value)}</p>`;
  const subheading = (title: string | undefined) =>
    title
      ? `<h2 style="margin: 24px 0 8px; font-family: ${fonts.heading}; font-size: 21px; font-weight: ${arabic ? 400 : 600}; color: ${C.foreground}; text-align: start;">${escapeHtml(title)}</h2>`
      : "";

  const blockHtml = (block: EmailBlock): string => {
    switch (block.kind) {
      case "paragraph":
        return block.link
          ? `<p style="margin: 0 0 16px; text-align: start; ${WRAP}">${escapeHtml(block.text)} <a href="${escapeHtml(block.link.url)}" style="color: ${C.primary};">${escapeHtml(block.link.label)}</a></p>`
          : paragraph(block.text);
      case "details":
        return `${subheading(block.title)}
${table("0 0 16px")}
${block.rows
  .map(
    (row) =>
      `<tr><td style="${cell(C.card, C["muted-foreground"], "padding: 8px 0 0; font-size: 13px;")}">${escapeHtml(row.label)}</td></tr>
<tr><td style="${cell(C.card, C.foreground, `padding: 0 0 8px; font-size: 16px; border-bottom: 1px solid ${C.border}; ${WRAP}`)}">${valueHtml(row.value)}</td></tr>`,
  )
  .join("\n")}
</table>`;
      case "items":
        return `${subheading(block.title)}
${table("0 0 8px")}
${block.rows
  .map(
    (row) => `<tr>
<td style="${cell(C.card, C.foreground, `padding: 10px 0; border-bottom: 1px solid ${C.border}; ${WRAP}`)}"><bdi style="font-weight: 600;">${escapeHtml(row.name)}</bdi><br><span style="font-size: 13px; color: ${C["muted-foreground"]};">${escapeHtml(row.detail)}</span></td>
<td style="${cell(C.card, C.foreground, `padding: 10px 0; padding-inline-start: 12px; border-bottom: 1px solid ${C.border}; text-align: end; white-space: nowrap; vertical-align: top;`)}"><bdi>${escapeHtml(row.amount)}</bdi></td>
</tr>`,
  )
  .join("\n")}
</table>`;
      case "totals":
        return `${table("0 0 16px")}
${block.rows
  .map((row, index) => {
    const weight = index === block.rows.length - 1 ? " font-weight: 700; font-size: 17px;" : "";
    return `<tr><td style="${cell(C.card, C.foreground, `padding: 6px 0;${weight}`)}">${escapeHtml(row.label)}</td><td style="${cell(C.card, C.foreground, `padding: 6px 0; text-align: end; white-space: nowrap;${weight}`)}"><bdi>${escapeHtml(row.value)}</bdi></td></tr>`;
  })
  .join("\n")}
</table>`;
      case "note":
        return `${table("8px 0 16px")}
<tr><td style="${cell(C.accent, C["accent-foreground"], `padding: 14px 16px; border-radius: 2px; ${WRAP}`)}"><p style="margin: 0 0 4px; font-weight: 700; text-align: start;">${escapeHtml(block.title)}</p><p style="margin: 0; text-align: start; white-space: pre-line;"><bdi>${escapeHtml(block.text)}</bdi></p></td></tr>
</table>`;
    }
  };

  const buttonHtml = button
    ? `<table role="presentation" dir="${dir}" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate; margin: 24px 0 8px;">
<tr><td bgcolor="${C.primary}" style="${cell(C.primary, C["primary-foreground"], "border-radius: 2px;")}"><a href="${escapeHtml(button.url)}" style="display: inline-block; padding: 14px 28px; font-family: ${fonts.body}; font-size: 15px; font-weight: 700; line-height: 20px; color: ${C["primary-foreground"]}; text-decoration: none; border-radius: 2px;${tracking(0.06)}">${escapeHtml(button.label)}</a></td></tr>
</table>
<p style="margin: 0 0 16px; font-size: 13px; color: ${C["muted-foreground"]}; text-align: start;">${escapeHtml(linkFallback)}<br><a href="${escapeHtml(button.url)}" dir="ltr" style="color: ${C.primary}; ${WRAP}">${escapeHtml(button.url)}</a></p>`
    : "";

  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
<style>
:root { color-scheme: light; }
@media (max-width: 620px) { .email-gutter { padding: 12px 6px !important; } .email-panel { padding: 24px 18px !important; } }
</style>
</head>
<body style="margin: 0; padding: 0; background-color: ${C.background}; color: ${C.foreground};">
<div style="display: none; max-height: 0; overflow: hidden; mso-hide: all;">${escapeHtml(preheader)}</div>
${table("0")}
<tr><td class="email-gutter" style="${cell(C.background, C.foreground, "padding: 24px 16px;")}">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; width: 100%; max-width: 600px; margin: 0 auto;">
<tr><td style="${cell(C.secondary, C.foreground, `padding: 30px 24px 24px; text-align: center; border-bottom: 1px solid ${C.border};`)}">
<img src="${escapeHtml(emailLogoUrl(base))}" width="${EMAIL_LOGO_SIZE.width}" height="${EMAIL_LOGO_SIZE.height}" alt="" style="display: block; margin: 0 auto 12px; border: 0; width: ${EMAIL_LOGO_SIZE.width}px; height: ${EMAIL_LOGO_SIZE.height}px;">
<p style="margin: 0; font-family: ${fonts.heading}; font-size: 40px; font-weight: 400; line-height: 1.15; color: ${C.foreground}; text-align: center;">${escapeHtml(site("common.logoWord"))} <span lang="${twinLocale}" dir="${getDirection(twinLocale)}" style="font-family: ${emailFonts(twinLocale).heading}; font-weight: 300; color: ${C.primary};">${escapeHtml(twinWord)}</span></p>
<p style="margin: 12px 0 0; font-family: ${fonts.body}; font-size: 13px; font-weight: 500; color: ${C.primary}; text-align: center;">${escapeHtml(site("common.logoSub"))}</p>
</td></tr>
<tr><td class="email-panel" style="${cell(C.card, C.foreground, "padding: 32px 28px; font-size: 16px; line-height: 1.6;")}">
<h1 style="margin: 0 0 20px; font-family: ${fonts.heading}; font-size: ${arabic ? 28 : 30}px; font-weight: ${arabic ? 400 : 600}; line-height: 1.25; color: ${C.foreground}; text-align: start;">${escapeHtml(heading)}</h1>
${blocks.map(blockHtml).join("\n")}
${buttonHtml}
${afterButton.map((value) => paragraph(value)).join("\n")}
${paragraph(signOff, " margin-top: 24px;")}
</td></tr>
<tr><td style="${cell(C.background, C["muted-foreground"], "padding: 20px 24px; font-size: 13px; line-height: 1.6; text-align: center;")}">
<p style="margin: 0 0 6px; font-family: ${fonts.heading}; font-size: 16px; color: ${C.foreground}; text-align: center;">${escapeHtml(storeName)}</p>
<p style="margin: 0 0 10px; text-align: center;"><a href="${escapeHtml(homeUrl)}" style="color: ${C.primary};">${escapeHtml(visitStore)}</a> &middot; <a href="${escapeHtml(contactUrl)}" style="color: ${C.primary};">${escapeHtml(contactUs)}</a></p>
<p style="margin: 0; text-align: center; ${WRAP}">${escapeHtml(reason)}</p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;

  const text = [
    heading,
    ...blocks.map(blockText),
    ...(button ? [`${button.label}: ${button.url}`] : []),
    ...afterButton,
    signOff,
    "--",
    storeName,
    `${visitStore}: ${homeUrl}`,
    `${contactUs}: ${contactUrl}`,
    reason,
  ].join("\n\n");

  // `links` holds the action link only, as the auth emails always have (e2e tests follow links[0]).
  return { subject, html, text, links: button ? [button.url] : [] };
}
