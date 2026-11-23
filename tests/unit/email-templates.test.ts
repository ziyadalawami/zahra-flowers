import { createFormatter } from "next-intl";
import { describe, expect, it } from "vitest";
import type { AppLocale } from "@/i18n/routing";
import { buildEmailLink, escapeHtml } from "@/lib/email/render";
import { buildPasswordChangedEmail } from "@/lib/email/templates/password-changed";
import { buildPasswordResetEmail } from "@/lib/email/templates/password-reset";
import { buildVerificationEmail } from "@/lib/email/templates/verification";
import { formatDateTime, INTL_FORMATS } from "@/lib/locale-format";

const BASE = "https://flowers.example";
const LOCALES: AppLocale[] = ["en", "ar"];
const DIRECTIONS = { en: "ltr", ar: "rtl" } as const;
const NASTY_NAME = "<script>alert('x')</script> & co";

function pathOf(url: string): string {
  return new URL(url).pathname;
}

/** Fails if a translation was missing: next-intl prints the key path instead of text. */
function expectNoRawKeys(text: string) {
  expect(text).not.toMatch(/\bemails\.[a-zA-Z]+\.[a-zA-Z]+\b/);
  expect(text).not.toMatch(/\{[a-zA-Z]+\}/);
}

function commonChecks(email: { subject: string; html: string; text: string }, locale: AppLocale) {
  expect(email.subject.trim()).not.toBe("");
  expect(email.html).toContain(`<html lang="${locale}" dir="${DIRECTIONS[locale]}">`);
  expect(email.html).toContain("text-align: start");
  expect(email.html).not.toContain("<script>");
  expect(email.html).toContain("&lt;script&gt;");
  expect(email.text).toContain(NASTY_NAME);
  expectNoRawKeys(email.html);
  expectNoRawKeys(email.text);
}

describe("buildEmailLink (FR-033)", () => {
  it("builds absolute links with the locale prefix", () => {
    expect(buildEmailLink(BASE, "ar", "/forgot-password")).toBe(
      "https://flowers.example/ar/forgot-password",
    );
    expect(buildEmailLink(`${BASE}/`, "en", "/verify-email/abc")).toBe(
      "https://flowers.example/en/verify-email/abc",
    );
  });
});

describe("escapeHtml", () => {
  it("escapes markup characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    );
  });
});

describe.each(LOCALES)("verification email (%s)", (locale) => {
  const url = buildEmailLink(BASE, locale, "/verify-email/token123");
  const email = buildVerificationEmail({ locale, name: NASTY_NAME, url });

  it("has the right direction, a subject and an escaped name", () => {
    commonChecks(email, locale);
  });

  it("links to the verify page in its own language", () => {
    expect(email.links).toEqual([url]);
    expect(pathOf(email.links[0])).toMatch(new RegExp(`^/${locale}/verify-email/`));
    expect(email.html).toContain(url);
    expect(email.text).toContain(url);
  });

  it("states the 24-hour expiry", () => {
    const expiry = locale === "en" ? "24 hours" : "24 ساعة";
    expect(email.text).toContain(expiry);
  });
});

describe.each(LOCALES)("password reset email (%s)", (locale) => {
  const url = buildEmailLink(BASE, locale, "/reset-password/token123");
  const email = buildPasswordResetEmail({ locale, name: NASTY_NAME, url });

  it("has the right direction, a subject and an escaped name", () => {
    commonChecks(email, locale);
  });

  it("links to the reset page in its own language", () => {
    expect(pathOf(email.links[0])).toMatch(new RegExp(`^/${locale}/reset-password/`));
  });

  it("states the 1-hour expiry", () => {
    const expiry = locale === "en" ? "1 hour" : "ساعة واحدة";
    expect(email.text).toContain(expiry);
  });
});

describe.each(LOCALES)("password changed email (%s)", (locale) => {
  const forgotPasswordUrl = buildEmailLink(BASE, locale, "/forgot-password");
  const changedAt = new Date("2026-11-20T09:05:00Z");
  const email = buildPasswordChangedEmail({ locale, name: NASTY_NAME, forgotPasswordUrl, changedAt, timeZone: "Asia/Riyadh" });

  it("has the right direction, a subject and an escaped name", () => {
    commonChecks(email, locale);
  });

  it("links to the forgot-password page and carries no token", () => {
    expect(email.links).toEqual([forgotPasswordUrl]);
    expect(pathOf(email.links[0])).toBe(`/${locale}/forgot-password`);
    expect(email.html).not.toMatch(/reset-password\/|verify-email\//);
  });

  it("says when it happened, in the store time zone (specs/019-admin-customers-formatting research R8)", () => {
    const time = formatDateTime(createFormatter({ locale, timeZone: "Asia/Riyadh", formats: INTL_FORMATS }), changedAt, "Asia/Riyadh");
    const line = locale === "en" ? `This happened on ${time}.` : `حدث ذلك في ${time}.`;
    expect(email.text).toContain(line);
    expect(email.html).toContain(time);
    // 09:05 UTC is 12:05 in Riyadh.
    if (locale === "en") expect(time).toMatch(/12:05/);
    // Western digits and an Arabic month name (specs/019-admin-customers-formatting FR-014, FR-017).
    if (locale === "ar") expect(time).toMatch(/^20 نوفمبر 2026/);
    expect(time).not.toMatch(/[٠-٩]/);
  });
});

describe.each(LOCALES)("account emails in the branded layout (specs/014-order-emails US4) (%s)", (locale) => {
  const footer = {
    en: "You're receiving this because someone used this address at Zahra Flowers.",
    ar: null,
  } as const;
  const emails = [
    buildVerificationEmail({ locale, name: "Sara", url: buildEmailLink(BASE, locale, "/verify-email/t") }),
    buildPasswordResetEmail({ locale, name: "Sara", url: buildEmailLink(BASE, locale, "/reset-password/t") }),
    buildPasswordChangedEmail({
      locale,
      name: "Sara",
      forgotPasswordUrl: buildEmailLink(BASE, locale, "/forgot-password"),
      changedAt: new Date("2026-11-20T09:05:00Z"),
      timeZone: "Asia/Riyadh",
    }),
  ];

  it.each(emails.map((email, index) => [index, email] as const))("email %i has the logo, the footer links and the old footer line", (_index, email) => {
    expect(email.html).toContain(`src="${BASE}/email/logo-mark.png"`);
    expect(email.html).toContain(`href="${BASE}/${locale}/contact"`);
    expect(email.html).toContain(`href="${BASE}/${locale}"`);
    if (footer[locale]) expect(email.text).toContain(footer[locale]);
    expect(email.links).toHaveLength(1);
  });
});
