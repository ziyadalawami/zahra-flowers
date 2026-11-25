import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ContactHelp } from "@/components/contact/contact-help";
import { ContactIntro } from "@/components/contact/contact-intro";
import { resolveLocale } from "@/i18n/resolve-locale";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "contact" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/contact",
  });
}

/**
 * Contact (redesign 2026-11-25): the email and studio hours beside a still life, then quick
 * answers to the questions customers ask most. There is no contact form; the email and hours
 * are stand-ins kept in `src/lib/store-contact.ts`.
 */
export default async function ContactPage({ params }: PageProps) {
  await resolveLocale(params);
  return (
    <>
      <ContactIntro />
      <ContactHelp />
    </>
  );
}
