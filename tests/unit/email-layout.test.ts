import { describe, expect, it } from "vitest";
import type { AppLocale } from "@/i18n/routing";
import { renderEmailLayout, type EmailBlock } from "@/lib/email/render";
import { EMAIL_COLORS, EMAIL_LOGO_PATH } from "@/lib/email/email-theme";
import arMessages from "../../messages/ar.json";
import enMessages from "../../messages/en.json";

/** The shared branded layout (specs/014-order-emails contracts/emails.md "Common layout"). */

const BASE = "https://flowers.example/";
const LOCALES: AppLocale[] = ["en", "ar"];
const NASTY = "<script>alert('x')</script>";
const MESSAGES = { en: enMessages, ar: arMessages } as const;

const BLOCKS: EmailBlock[] = [
  { kind: "paragraph", text: `Hello ${NASTY}` },
  { kind: "details", title: "Delivery", rows: [{ label: "Recipient", value: NASTY }, { label: "Phone", value: { text: "+966500000000", ltr: true } }] },
  { kind: "items", title: "Items", rows: [{ name: NASTY, detail: "2 × $10.00", amount: "$20.00" }] },
  { kind: "totals", rows: [{ label: "Subtotal", value: "$20.00" }, { label: "Total", value: "$25.00" }] },
  { kind: "note", title: "Gift message", text: NASTY },
];

function render(locale: AppLocale) {
  return renderEmailLayout({
    locale,
    subject: "Subject line",
    preheader: "Preview line",
    heading: "Main heading",
    blocks: BLOCKS,
    button: { label: "View your order", url: `https://flowers.example/${locale}/orders/K7MQ4T9D` },
    afterButton: ["After the button"],
    reason: "Why you got this",
    baseUrl: BASE,
  });
}

describe.each(LOCALES)("renderEmailLayout (%s)", (locale) => {
  const email = render(locale);
  const dir = locale === "ar" ? "rtl" : "ltr";

  it("sets the language and direction on the document and its tables", () => {
    expect(email.html).toContain(`<html lang="${locale}" dir="${dir}">`);
    expect(email.html).toContain(`<table role="presentation" dir="${dir}"`);
    expect(email.html).toContain("<title>Subject line</title>");
  });

  it("escapes every value and never emits markup from content", () => {
    expect(email.html).not.toContain("<script>");
    expect(email.html.match(/&lt;script&gt;/g)?.length).toBe(4);
  });

  it("isolates Western values and keeps every block in the plain text (FR-015)", () => {
    expect(email.html).toContain('<bdi dir="ltr">+966500000000</bdi>');
    for (const part of ["Main heading", "Recipient: ", "Phone: +966500000000", "2 × $10.00", "Total: $25.00", "Gift message", "After the button", "Why you got this"]) {
      expect(email.text).toContain(part);
    }
  });

  it("puts the button link first and repeats it in the text", () => {
    const url = `https://flowers.example/${locale}/orders/K7MQ4T9D`;
    expect(email.links).toEqual([url]);
    expect(email.text).toContain(`View your order: ${url}`);
    expect(email.html).toContain(`href="${url}"`);
  });

  it("links the footer to the store and contact pages in the email's language", () => {
    expect(email.html).toContain(`href="https://flowers.example/${locale}"`);
    expect(email.html).toContain(`href="https://flowers.example/${locale}/contact"`);
    expect(email.html).toContain(MESSAGES[locale].emails.common.storeName);
  });

  it("uses logical alignment only, never left or right", () => {
    expect(email.html).toContain("text-align: start");
    expect(email.html).not.toMatch(/text-align:\s*(left|right)/);
    expect(email.html).not.toMatch(/(margin|padding|border)-(left|right)/);
    expect(email.html).not.toMatch(/align="(left|right)"/);
  });

  it("shows the flower mark and the store name as text, so images-off still names the store (FR-013)", () => {
    expect(email.html).toContain(`src="https://flowers.example${EMAIL_LOGO_PATH}"`);
    expect(email.html).toMatch(/<img [^>]*width="\d+" height="\d+" alt=""/);
    expect(email.html).toContain(MESSAGES[locale].common.logoWord);
    expect(email.html).toContain(MESSAGES[locale].common.logoSub);
  });

  it("keeps a light design in dark-mode apps (research R7)", () => {
    expect(email.html).toContain('<meta name="color-scheme" content="light">');
    expect(email.html).toContain('<meta name="supported-color-schemes" content="light">');
    // Every table cell sets its background and its text color together (Outlook-only wrappers in
    // conditional comments hold no text).
    const visible = email.html.replace(/<!--[\s\S]*?-->/g, "");
    for (const td of visible.match(/<td[^>]*>/g) ?? []) {
      expect(td).toMatch(/background-color: #[0-9a-f]{6}; color: #[0-9a-f]{6};/);
    }
  });

  it("only uses the theme's colors", () => {
    const palette = new Set(Object.values(EMAIL_COLORS).map((hex) => hex.toLowerCase()));
    for (const hex of email.html.match(/#[0-9a-fA-F]{6}\b/g) ?? []) {
      expect(palette).toContain(hex.toLowerCase());
    }
  });
});

describe("letter-spacing", () => {
  it("tracks the Latin wordmark and never Arabic text", () => {
    expect(render("en").html).toContain("letter-spacing");
    expect(render("ar").html).not.toContain("letter-spacing");
  });
});
